import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import type { CommandBus } from '@open-mercato/shared/lib/commands'
import { isCrudHttpError, CrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { getCommandInterceptorHttpRejection } from '@open-mercato/shared/lib/commands/errors'
import { readJsonSafe } from '@open-mercato/shared/lib/http/readJsonSafe'
import { runRouteMutationGuards } from '@open-mercato/shared/lib/crud/route-mutation-guard'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { GlAccount, GlJournalEntry, GlPeriod } from '../../../data/entities'
import { evaluatePeriodPosting, fromMinorUnits, toMinorUnits } from '../../../lib/glService'
import { FINANCIAL_ERROR_CODES, FinancialRuleError, financialFallbackMessage, type FinancialErrorCode } from '../../../lib/errors'
import { FINANCIAL_ENTRY_ENTITY_ID } from '../../../commands/ledger'
import { OPENING_BALANCES_POST_COMMAND_ID } from '../../../commands/moneyActions'
import { resolveActionContext } from '../../ledgerAction'

const logger = createLogger('financial')

export const metadata = {
  path: '/financial/opening-balances/import',
  POST: { requireAuth: true, requireFeatures: ['financial.post'] },
}

const importRowSchema = z.object({
  rowNumber: z.number().int().min(1),
  payload: z.record(z.string(), z.unknown()),
})

const importBodySchema = z.object({
  mode: z.enum(['dry-run', 'commit']),
  openingDate: z.string().trim().min(1),
  description: z.string().trim().min(1).max(1000),
  currencyCode: z.string().trim().length(3),
  rows: z.array(importRowSchema).min(1).max(1000),
})

type RowReport = {
  rowNumber: number
  status: 'valid' | 'invalid' | 'created' | 'failed'
  errors: string[]
}

type OpeningLine = {
  accountId: string
  debitAmount: string
  creditAmount: string
  description: string | null
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function readAmount(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  return null
}

function isFinancialErrorCode(value: string): value is FinancialErrorCode {
  return (FINANCIAL_ERROR_CODES as readonly string[]).includes(value)
}

function errorMessage(translate: (key: string, fallback: string) => string, code: FinancialErrorCode): string {
  return translate(`financial.errors.${code}`, financialFallbackMessage(code))
}

export async function POST(req: Request): Promise<Response> {
  try {
    const context = await resolveActionContext(req)
    const { translate } = await resolveTranslations()
    const userId = context.ctx.auth?.sub
    if (!userId) throw new CrudHttpError(401, { error: translate('errors.unauthorized', 'Unauthorized') })
    const raw = await readJsonSafe(req, {})
    const parsedBody = importBodySchema.parse(raw ?? {})
    const currencyCode = parsedBody.currencyCode.toUpperCase()

    const guarded = await runRouteMutationGuards({
      container: context.ctx.container,
      req,
      auth: { userId, tenantId: context.tenantId, organizationId: context.organizationId },
      input: {
        resourceKind: FINANCIAL_ENTRY_ENTITY_ID,
        resourceId: 'import:opening-balances',
        operation: 'create',
        mutationPayload: { mode: parsedBody.mode, rowCount: parsedBody.rows.length },
      },
    })
    if (!guarded.ok) return guarded.response

    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const scope = { tenantId: context.tenantId, organizationId: context.organizationId }
    const existingOpening = await em.findOne(GlJournalEntry, {
      ...scope,
      status: 'posted',
      entryType: 'opening',
    })
    if (existingOpening) {
      return NextResponse.json({
        error: translate(
          'financial.errors.opening_balances_already_posted',
          'Opening balances have already been posted for this organization.',
        ),
      }, { status: 409 })
    }

    const topLevelErrors: string[] = []
    const openingDate = new Date(parsedBody.openingDate)
    if (Number.isNaN(openingDate.getTime())) {
      topLevelErrors.push(errorMessage(translate, 'invalid_period'))
    } else {
      const period = await em.findOne(GlPeriod, {
        ...scope,
        startDate: { $lte: openingDate },
        endDate: { $gte: openingDate },
      })
      if (!period) {
        topLevelErrors.push(errorMessage(translate, 'invalid_period'))
      } else {
        const gate = evaluatePeriodPosting(period.status, true)
        if (!gate.allowed) topLevelErrors.push(errorMessage(translate, gate.code))
      }
    }

    const accounts = await em.find(GlAccount, { ...scope, deletedAt: null })
    const accountByCode = new Map(accounts.map((account) => [account.code.trim(), account]))
    const reports: RowReport[] = []
    const validRows: Array<{ rowNumber: number; line: OpeningLine }> = []
    const seenCodes = new Set<string>()
    let totalDebit = 0n
    let totalCredit = 0n
    let numericRows = 0

    for (const row of parsedBody.rows) {
      const errors: string[] = []
      const accountCode = readString(row.payload.accountCode)
      const account = accountCode ? accountByCode.get(accountCode) : undefined
      if (!accountCode) {
        errors.push(translate('financial.openingBalances.import.error.accountRequired', 'Account code is required.'))
      } else if (!account) {
        errors.push(translate(
          'financial.openingBalances.import.error.accountNotFound',
          'Account code {code} was not found in the chart of accounts.',
          { code: accountCode },
        ))
      } else if (seenCodes.has(accountCode)) {
        errors.push(translate(
          'financial.openingBalances.import.error.duplicateAccount',
          'Account code {code} appears more than once in the file.',
          { code: accountCode },
        ))
      } else {
        seenCodes.add(accountCode)
      }

      const debitText = readAmount(row.payload.debitAmount)
      const creditText = readAmount(row.payload.creditAmount)
      let debitUnits = 0n
      let creditUnits = 0n
      let amountsValid = true
      try {
        debitUnits = debitText === null ? 0n : toMinorUnits(debitText)
      } catch (err) {
        amountsValid = false
        if (err instanceof FinancialRuleError) errors.push(errorMessage(translate, err.code))
        else throw err
      }
      try {
        creditUnits = creditText === null ? 0n : toMinorUnits(creditText)
      } catch (err) {
        amountsValid = false
        if (err instanceof FinancialRuleError) errors.push(errorMessage(translate, err.code))
        else throw err
      }
      if (amountsValid && (debitUnits < 0n || creditUnits < 0n)) {
        amountsValid = false
        errors.push(errorMessage(translate, 'negative_amount'))
      }
      if (amountsValid) {
        const singleSided = (debitUnits > 0n && creditUnits === 0n) || (creditUnits > 0n && debitUnits === 0n)
        if (!singleSided) {
          errors.push(errorMessage(translate, 'entry_line_single_sided'))
        } else {
          numericRows += 1
          totalDebit += debitUnits
          totalCredit += creditUnits
        }
      }
      if (account && amountsValid && account.currencyCode.toUpperCase() !== currencyCode && errors.length === 0) {
        errors.push(errorMessage(translate, 'currency_mismatch'))
      }

      if (errors.length || !account) {
        reports.push({ rowNumber: row.rowNumber, status: 'invalid', errors })
        continue
      }
      reports.push({ rowNumber: row.rowNumber, status: 'valid', errors: [] })
      validRows.push({
        rowNumber: row.rowNumber,
        line: {
          accountId: account.id,
          debitAmount: fromMinorUnits(debitUnits),
          creditAmount: fromMinorUnits(creditUnits),
          description: readString(row.payload.description),
        },
      })
    }

    if (numericRows > 0 && numericRows < 2) {
      topLevelErrors.push(errorMessage(translate, 'entry_requires_two_lines'))
    }
    if (numericRows >= 2 && totalDebit !== totalCredit) {
      topLevelErrors.push(errorMessage(translate, 'opening_balances_not_balanced'))
    }

    const totals = {
      debit: fromMinorUnits(totalDebit),
      credit: fromMinorUnits(totalCredit),
      balanced: totalDebit === totalCredit,
    }
    const validCount = reports.filter((report) => report.status === 'valid').length
    const invalidCount = reports.length - validCount

    if (parsedBody.mode === 'dry-run') {
      await guarded.runAfterSuccess()
      return NextResponse.json({
        ok: true,
        mode: 'dry-run',
        summary: { total: reports.length, valid: validCount, invalid: invalidCount },
        rows: reports,
        totals,
        errors: topLevelErrors,
      })
    }

    if (topLevelErrors.length > 0 || invalidCount > 0 || validCount === 0) {
      await guarded.runAfterSuccess()
      return NextResponse.json({
        error: translate(
          'financial.openingBalances.import.error.invalidRows',
          'Fix the validation problems before importing the opening balances.',
        ),
        errors: topLevelErrors,
      }, { status: 400 })
    }

    const commandBus = context.ctx.container.resolve('commandBus') as CommandBus
    const { result } = await commandBus.execute<Record<string, unknown>, Record<string, unknown>>(
      OPENING_BALANCES_POST_COMMAND_ID,
      {
        input: {
          openingDate: parsedBody.openingDate,
          description: parsedBody.description,
          currencyCode,
          lines: validRows.map((row) => row.line),
        },
        ctx: context.ctx,
      },
    )
    for (const report of reports) report.status = 'created'
    await guarded.runAfterSuccess()
    return NextResponse.json({
      ok: true,
      mode: 'commit',
      summary: {
        total: reports.length,
        invalid: invalidCount,
        created: 1,
        failed: 0,
      },
      rows: reports,
      totals,
      entry: result,
    })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    const interceptorRejection = getCommandInterceptorHttpRejection(err)
    if (interceptorRejection) return NextResponse.json(interceptorRejection.body, { status: interceptorRejection.status })
    const { translate } = await resolveTranslations()
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: translate('errors.invalid_input', 'Invalid input'), details: err.issues }, { status: 400 })
    }
    logger.error('financial.opening_balances.import_failed', { err })
    return NextResponse.json(
      { error: translate('financial.openingBalances.import.error.failed', 'Unable to import the opening balances.') },
      { status: 400 },
    )
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Financial',
  summary: 'Import opening balances from a spreadsheet',
  methods: {
    POST: {
      summary: 'Validate (dry-run) or post opening balances as one opening journal entry',
      requestBody: { contentType: 'application/json', schema: importBodySchema },
      responses: [{
        status: 200,
        description: 'Per-row validation or posting report',
        schema: z.object({
          ok: z.boolean(),
          mode: z.enum(['dry-run', 'commit']),
          summary: z.object({
            total: z.number(),
            valid: z.number().optional(),
            invalid: z.number(),
            created: z.number().optional(),
            failed: z.number().optional(),
          }),
          rows: z.array(z.object({
            rowNumber: z.number(),
            status: z.enum(['valid', 'invalid', 'created', 'failed']),
            errors: z.array(z.string()),
          })),
          totals: z.object({
            debit: z.string(),
            credit: z.string(),
            balanced: z.boolean(),
          }),
          errors: z.array(z.string()).optional(),
          entry: z.record(z.string(), z.unknown()).optional(),
        }),
      }],
    },
  },
}

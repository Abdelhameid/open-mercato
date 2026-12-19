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
import { GlAccount } from '../../../data/entities'
import { createAccountSchema } from '../../../data/validators'
import { FINANCIAL_ACCOUNT_ENTITY_ID } from '../../../commands/ledger'
import { resolveActionContext } from '../../ledgerAction'

const logger = createLogger('financial')

export const metadata = {
  path: '/financial/accounts/import',
  POST: { requireAuth: true, requireFeatures: ['financial.write'] },
}

const importRowSchema = z.object({
  rowNumber: z.number().int().min(1),
  payload: z.record(z.string(), z.unknown()),
})

const importBodySchema = z.object({
  mode: z.enum(['dry-run', 'commit']),
  rows: z.array(importRowSchema).min(1).max(1000),
})

type RowReport = {
  rowNumber: number
  status: 'valid' | 'invalid' | 'created' | 'failed'
  errors: string[]
}

function issueMessages(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.filter((part) => part !== undefined).join('.')
    return path ? `${path}: ${issue.message}` : issue.message
  })
}

function normalizeParentCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeAccountPayload(payload: Record<string, unknown>): {
  input: Record<string, unknown>
  parentCode: string | null
} {
  const { parentCode: rawParentCode, ...rest } = payload
  const currencyCode = typeof rest.currencyCode === 'string' && rest.currencyCode.trim().length > 0
    ? rest.currencyCode.trim().toUpperCase()
    : 'SAR'
  const countryCode = typeof rest.countryCode === 'string' && rest.countryCode.trim().length > 0
    ? rest.countryCode.trim().toUpperCase()
    : undefined
  const input: Record<string, unknown> = { ...rest, currencyCode }
  if (countryCode) input.countryCode = countryCode
  return { input, parentCode: normalizeParentCode(rawParentCode) }
}

export async function POST(req: Request): Promise<Response> {
  try {
    const context = await resolveActionContext(req)
    const { translate } = await resolveTranslations()
    const userId = context.ctx.auth?.sub
    if (!userId) throw new CrudHttpError(401, { error: translate('errors.unauthorized', 'Unauthorized') })
    const raw = await readJsonSafe(req, {})
    const body = importBodySchema.parse(raw ?? {})

    const guarded = await runRouteMutationGuards({
      container: context.ctx.container,
      req,
      auth: { userId, tenantId: context.tenantId, organizationId: context.organizationId },
      input: {
        resourceKind: FINANCIAL_ACCOUNT_ENTITY_ID,
        resourceId: 'import:accounts',
        operation: 'create',
        mutationPayload: { mode: body.mode, rowCount: body.rows.length },
      },
    })
    if (!guarded.ok) return guarded.response

    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const existing = await em.find(GlAccount, {
      tenantId: context.tenantId,
      organizationId: context.organizationId,
      deletedAt: null,
    })
    const existingByCode = new Map(existing.map((account) => [account.code.trim(), account]))
    const batchCodes = new Set<string>()
    for (const row of body.rows) {
      const { input } = normalizeAccountPayload(row.payload)
      if (typeof input.code === 'string' && input.code.trim().length > 0) batchCodes.add(input.code.trim())
    }

    const reports: RowReport[] = []
    const validRows: Array<{ rowNumber: number; input: Record<string, unknown>; parentCode: string | null }> = []
    const seenCodes = new Set<string>()

    for (const row of body.rows) {
      const errors: string[] = []
      const { input, parentCode } = normalizeAccountPayload(row.payload)
      const parsed = createAccountSchema.safeParse(input)
      if (!parsed.success) {
        errors.push(...issueMessages(parsed.error))
      }
      let data: Record<string, unknown> | null = parsed.success ? parsed.data as Record<string, unknown> : null
      const code = typeof data?.code === 'string' ? data.code.trim() : null
      if (code) {
        if (existingByCode.has(code)) {
          errors.push(translate('financial.accounts.import.error.duplicateCode', 'Account code {code} already exists.', { code }))
        } else if (seenCodes.has(code)) {
          errors.push(translate('financial.accounts.import.error.duplicateInFile', 'Account code {code} appears more than once in the file.', { code }))
        } else {
          seenCodes.add(code)
        }
      }
      if (data && parentCode) {
        if (parentCode === code) {
          errors.push(translate('financial.accounts.import.error.parentSelf', 'An account cannot be its own parent.'))
        } else if (!existingByCode.has(parentCode) && !batchCodes.has(parentCode)) {
          errors.push(translate('financial.accounts.import.error.parentNotFound', 'Parent account code {code} was not found.', { code: parentCode }))
        }
      }
      if (errors.length || !data) {
        reports.push({ rowNumber: row.rowNumber, status: 'invalid', errors })
        continue
      }
      reports.push({ rowNumber: row.rowNumber, status: 'valid', errors: [] })
      validRows.push({ rowNumber: row.rowNumber, input: data, parentCode })
    }

    const validCount = reports.filter((report) => report.status === 'valid').length
    if (body.mode === 'dry-run') {
      await guarded.runAfterSuccess()
      return NextResponse.json({
        ok: true,
        mode: 'dry-run',
        summary: { total: reports.length, valid: validCount, invalid: reports.length - validCount },
        rows: reports,
      })
    }

    const commandBus = context.ctx.container.resolve('commandBus') as CommandBus
    const createdByCode = new Map<string, string>()
    const createdEntries: Array<{ rowNumber: number; code: string; id: string; parentCode: string | null }> = []
    let created = 0
    for (const row of validRows) {
      const report = reports.find((entry) => entry.rowNumber === row.rowNumber)
      try {
        const { result } = await commandBus.execute<Record<string, unknown>, { id: string }>(
          'financial.accounts.create',
          { input: row.input, ctx: context.ctx },
        )
        const code = String(row.input.code ?? '')
        createdByCode.set(code, result.id)
        createdEntries.push({ rowNumber: row.rowNumber, code, id: result.id, parentCode: row.parentCode })
        created += 1
        if (report) report.status = 'created'
      } catch (error) {
        if (report) {
          report.status = 'failed'
          report.errors = [isCrudHttpError(error)
            ? String((error.body as { error?: string }).error ?? translate('financial.accounts.import.error.failed', 'The account could not be saved.'))
            : translate('financial.accounts.import.error.failed', 'The account could not be saved.')]
        }
      }
    }

    for (const entry of createdEntries) {
      if (!entry.parentCode) continue
      const parentId = existingByCode.get(entry.parentCode)?.id ?? createdByCode.get(entry.parentCode)
      if (!parentId) continue
      try {
        await commandBus.execute('financial.accounts.update', {
          input: { id: entry.id, parentId },
          ctx: context.ctx,
        })
      } catch (error) {
        const report = reports.find((item) => item.rowNumber === entry.rowNumber)
        const message = isCrudHttpError(error)
          ? String((error.body as { error?: string }).error ?? translate('financial.accounts.import.error.parentLinkFailed', 'The parent account could not be linked.'))
          : translate('financial.accounts.import.error.parentLinkFailed', 'The parent account could not be linked.')
        if (report) {
          report.status = 'failed'
          report.errors = [...report.errors, message]
        }
        created -= 1
      }
    }

    await guarded.runAfterSuccess()
    return NextResponse.json({
      ok: true,
      mode: 'commit',
      summary: {
        total: reports.length,
        invalid: reports.length - validCount,
        created,
        failed: validCount - created,
      },
      rows: reports,
    })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    const interceptorRejection = getCommandInterceptorHttpRejection(err)
    if (interceptorRejection) return NextResponse.json(interceptorRejection.body, { status: interceptorRejection.status })
    const { translate } = await resolveTranslations()
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: translate('errors.invalid_input', 'Invalid input'), details: err.issues }, { status: 400 })
    }
    logger.error('financial.accounts.import_failed', { err })
    return NextResponse.json(
      { error: translate('financial.accounts.import.error.failed', 'The account could not be saved.') },
      { status: 400 },
    )
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Financial',
  summary: 'Import accounts from a spreadsheet',
  methods: {
    POST: {
      summary: 'Validate (dry-run) or commit a batch of general-ledger accounts',
      requestBody: { contentType: 'application/json', schema: importBodySchema },
      responses: [{
        status: 200,
        description: 'Per-row validation or creation report',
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
        }),
      }],
    },
  },
}

import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { CommandBus, CommandRuntimeContext } from '@open-mercato/shared/lib/commands'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import { getAuthFromRequest } from '@open-mercato/shared/lib/auth/server'
import { resolveOrganizationScopeForRequest } from '@open-mercato/core/modules/directory/utils/organizationScope'
import { resolveTranslations } from '@open-mercato/shared/lib/i18n/server'
import { CrudHttpError, isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { getCommandInterceptorHttpRejection } from '@open-mercato/shared/lib/commands/errors'
import { readJsonSafe } from '@open-mercato/shared/lib/http/readJsonSafe'
import { runRouteMutationGuards } from '@open-mercato/shared/lib/crud/route-mutation-guard'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { companyCreateSchema, personCreateSchema } from '../data/validators'
import type { CustomerImportKind } from './customerImport'

const logger = createLogger('customers')

export const customerImportRowSchema = z.object({
  rowNumber: z.number().int().min(1),
  payload: z.record(z.string(), z.unknown()),
})

export const customerImportBodySchema = z.object({
  mode: z.enum(['dry-run', 'commit']),
  rows: z.array(customerImportRowSchema).min(1).max(1000),
})

export const customerImportResponseSchema = z.object({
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
})

type RowReport = {
  rowNumber: number
  status: 'valid' | 'invalid' | 'created' | 'failed'
  errors: string[]
}

function issueMessages(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.filter((part) => part !== undefined && part !== 'tenantId' && part !== 'organizationId').join('.')
    return path ? `${path}: ${issue.message}` : issue.message
  })
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toLowerCase()
  return normalized.length > 0 ? normalized : null
}

export async function runCustomerImport(req: Request, kind: CustomerImportKind): Promise<Response> {
  try {
    const container = await createRequestContainer()
    const auth = await getAuthFromRequest(req)
    const { translate } = await resolveTranslations()
    if (!auth?.tenantId || !auth.sub) {
      throw new CrudHttpError(401, { error: translate('errors.unauthorized', 'Unauthorized') })
    }
    const organizationScope = await resolveOrganizationScopeForRequest({ container, auth, request: req })
    const organizationId = organizationScope?.selectedId ?? auth.orgId ?? null
    if (!organizationId) {
      throw new CrudHttpError(400, {
        error: translate('customers.errors.context_required', 'Organization and tenant context required'),
      })
    }
    const tenantId = auth.tenantId
    const ctx: CommandRuntimeContext = {
      container,
      auth,
      organizationScope,
      selectedOrganizationId: organizationId,
      organizationIds: organizationScope?.filterIds ?? (auth.orgId ? [auth.orgId] : null),
      request: req,
    }
    const raw = await readJsonSafe(req, {})
    const body = customerImportBodySchema.parse(raw ?? {})
    const resourceKind = kind === 'person' ? 'customers.person' : 'customers.company'
    const resourceId = `import:${kind}s`
    const guarded = await runRouteMutationGuards({
      container,
      req,
      auth: { userId: auth.sub, tenantId, organizationId },
      input: {
        resourceKind,
        resourceId,
        operation: 'create',
        mutationPayload: { mode: body.mode, rowCount: body.rows.length, kind },
      },
    })
    if (!guarded.ok) return guarded.response

    const schema = kind === 'person' ? personCreateSchema : companyCreateSchema
    const commandId = kind === 'person' ? 'customers.people.create' : 'customers.companies.create'
    const reports: RowReport[] = []
    const validRows: Array<{ rowNumber: number; input: Record<string, unknown> }> = []
    const seenEmails = new Set<string>()

    for (const row of body.rows) {
      const errors: string[] = []
      const candidate = {
        ...row.payload,
        tenantId,
        organizationId,
      }
      const parsed = schema.safeParse(candidate)
      if (!parsed.success) {
        errors.push(...issueMessages(parsed.error))
      }
      const email = normalizeEmail((row.payload as Record<string, unknown>).primaryEmail)
      if (email) {
        if (seenEmails.has(email)) {
          errors.push(translate('customers.import.error.duplicateEmail', 'Email {email} appears more than once in the file.', { email }))
        } else {
          seenEmails.add(email)
        }
      }
      if (errors.length || !parsed.success) {
        reports.push({ rowNumber: row.rowNumber, status: 'invalid', errors })
        continue
      }
      reports.push({ rowNumber: row.rowNumber, status: 'valid', errors: [] })
      validRows.push({ rowNumber: row.rowNumber, input: parsed.data as Record<string, unknown> })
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

    const commandBus = container.resolve('commandBus') as CommandBus
    let created = 0
    for (const row of validRows) {
      const report = reports.find((entry) => entry.rowNumber === row.rowNumber)
      try {
        await commandBus.execute(commandId, { input: row.input, ctx })
        created += 1
        if (report) report.status = 'created'
      } catch (error) {
        if (report) {
          report.status = 'failed'
          report.errors = [isCrudHttpError(error)
            ? String((error.body as { error?: string }).error ?? translate('customers.import.error.failed', 'The customer could not be imported.'))
            : translate('customers.import.error.failed', 'The customer could not be imported.')]
        }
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
    logger.error('customers.import_failed', { err })
    return NextResponse.json(
      { error: translate('customers.import.error.failed', 'The customer could not be imported.') },
      { status: 400 },
    )
  }
}

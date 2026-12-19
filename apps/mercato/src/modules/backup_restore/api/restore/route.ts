import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { CrudHttpError, isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { getCommandInterceptorHttpRejection } from '@open-mercato/shared/lib/commands/errors'
import { readJsonSafe } from '@open-mercato/shared/lib/http/readJsonSafe'
import { runRouteMutationGuards } from '@open-mercato/shared/lib/crud/route-mutation-guard'
import { createLogger } from '@open-mercato/shared/lib/logger'
import {
  BackupError,
  createEntityManagerExecutor,
  restoreOrganizationBackup,
  type BackupValidationCode,
  type RestoreMode,
} from '../../lib/backup'
import { resolveBackupActionContext } from '../../lib/actionContext'

const logger = createLogger('backup_restore')

export const metadata = {
  path: '/backup_restore/restore',
  POST: { requireAuth: true, requireFeatures: ['backup_restore.manage'] },
}

const restoreBodySchema = z.object({
  mode: z.enum(['merge', 'replace']),
  backup: z.record(z.string(), z.unknown()),
})

const ERROR_FALLBACKS: Record<BackupValidationCode, string> = {
  invalid_format: 'The file is not a valid Open Mercato backup.',
  unsupported_version: 'This backup version is not supported.',
  invalid_scope: 'The backup file has no organization scope.',
  invalid_tables: 'The backup file has an invalid tables section.',
  invalid_mode: 'Choose a restore mode.',
  scope_mismatch: 'This backup belongs to a different organization and cannot be restored here.',
  unsupported_table: 'The backup contains a table this system cannot restore.',
}

function backupErrorMessage(
  translate: (key: string, fallback?: string, params?: Record<string, unknown>) => string,
  error: BackupError,
): string {
  const fallback = ERROR_FALLBACKS[error.code]
  if (error.code === 'unsupported_table') {
    return translate(`backup_restore.errors.${error.code}`, 'The backup contains a table this system cannot restore: {table}', {
      table: error.message,
    })
  }
  return translate(`backup_restore.errors.${error.code}`, fallback)
}

export async function POST(req: Request): Promise<Response> {
  try {
    const context = await resolveBackupActionContext(req)
    if (!context.userId) {
      throw new CrudHttpError(401, { error: context.translate('errors.unauthorized', 'Unauthorized') })
    }
    const raw = await readJsonSafe(req, {})
    const body = restoreBodySchema.parse(raw ?? {})
    const guarded = await runRouteMutationGuards({
      container: context.ctx.container,
      req,
      auth: { userId: context.userId, tenantId: context.tenantId, organizationId: context.organizationId },
      input: {
        resourceKind: 'backup_restore:organization_backup',
        resourceId: 'restore',
        operation: 'update',
        mutationPayload: { mode: body.mode },
      },
    })
    if (!guarded.ok) return guarded.response

    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const summary = await em.transactional(async (tx) =>
      restoreOrganizationBackup(
        createEntityManagerExecutor(tx),
        { tenantId: context.tenantId, organizationId: context.organizationId },
        body.backup,
        body.mode as RestoreMode,
      ),
    )
    await guarded.runAfterSuccess()
    return NextResponse.json({ ok: true, summary })
  } catch (err) {
    if (err instanceof BackupError) {
      let translate: (key: string, fallback?: string, params?: Record<string, unknown>) => string = (_key, fallback) => fallback ?? ''
      try {
        translate = (await resolveBackupActionContext(req)).translate
      } catch {
        // fall back to the default message
      }
      return NextResponse.json({ error: backupErrorMessage(translate, err), code: err.code }, { status: 400 })
    }
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    const interceptorRejection = getCommandInterceptorHttpRejection(err)
    if (interceptorRejection) return NextResponse.json(interceptorRejection.body, { status: interceptorRejection.status })
    const { translate } = await import('@open-mercato/shared/lib/i18n/server').then((mod) => mod.resolveTranslations())
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: translate('errors.invalid_input', 'Invalid input'), details: err.issues }, { status: 400 })
    }
    logger.error('backup_restore.restore_failed', { err })
    return NextResponse.json(
      { error: translate('backup_restore.errors.restore_failed', 'Unable to restore the backup.') },
      { status: 500 },
    )
  }
}

const restoreResponseSchema = z.object({
  ok: z.boolean(),
  summary: z.object({
    mode: z.enum(['merge', 'replace']),
    tables: z.number(),
    rowsInBackup: z.number(),
    inserted: z.number(),
    skipped: z.number(),
    deleted: z.number(),
  }),
})

export const openApi: OpenApiRouteDoc = {
  tag: 'Backup & Restore',
  summary: 'Restore an organization backup',
  methods: {
    POST: {
      summary: 'Restore a previously exported backup into the current organization',
      requestBody: {
        contentType: 'application/json',
        schema: restoreBodySchema,
      },
      responses: [{
        status: 200,
        description: 'Restore summary',
        schema: restoreResponseSchema,
      }],
    },
  },
}

import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { createEntityManagerExecutor, exportOrganizationBackup } from '../../lib/backup'
import { resolveBackupActionContext } from '../../lib/actionContext'

const logger = createLogger('backup_restore')

export const metadata = {
  path: '/backup_restore/export',
  GET: { requireAuth: true, requireFeatures: ['backup_restore.manage'] },
}

export async function GET(req: Request): Promise<Response> {
  try {
    const context = await resolveBackupActionContext(req)
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const backup = await exportOrganizationBackup(createEntityManagerExecutor(em), {
      tenantId: context.tenantId,
      organizationId: context.organizationId,
    })
    return NextResponse.json(backup)
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    const { translate } = await import('@open-mercato/shared/lib/i18n/server').then((mod) => mod.resolveTranslations())
    logger.error('backup_restore.export_failed', { err })
    return NextResponse.json(
      { error: translate('backup_restore.errors.export_failed', 'Unable to create the backup.') },
      { status: 500 },
    )
  }
}

const backupResponseSchema = z.object({
  format: z.literal('open-mercato-organization-backup'),
  version: z.number(),
  exportedAt: z.string(),
  tenantId: z.string().uuid(),
  organizationId: z.string().uuid(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  counts: z.record(z.string(), z.number()),
  totalRows: z.number(),
})

export const openApi: OpenApiRouteDoc = {
  tag: 'Backup & Restore',
  summary: 'Export an organization backup',
  methods: {
    GET: {
      summary: 'Download a JSON backup of the current organization records',
      responses: [{
        status: 200,
        description: 'Backup payload',
        schema: backupResponseSchema,
      }],
    },
  },
}

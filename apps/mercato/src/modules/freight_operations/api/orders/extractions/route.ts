import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { FreightDocumentExtraction, FreightDocumentLink } from '../../../data/entities'
import { resolveFreightActionContext } from '../../../lib/apiAction'
import { serializeDocumentLink, serializeExtraction } from '../../../lib/extraction/serialize'

const logger = createLogger('freight_operations')

export const metadata = {
  path: '/freight_operations/orders/extractions',
  GET: { requireAuth: true, requireFeatures: ['freight.read'] },
}

const querySchema = z.object({ orderId: z.string().uuid() })

type AttachmentMetadataRow = {
  id: string
  file_name: string | null
  mime_type: string | null
  file_size: number | null
}

export async function GET(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const url = new URL(req.url)
    const parsed = querySchema.parse({ orderId: url.searchParams.get('orderId') })
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const scope = { tenantId: context.tenantId, organizationId: context.organizationId }
    const rows = await em.find(
      FreightDocumentExtraction,
      { ...scope, orderId: parsed.orderId, deletedAt: null },
      { orderBy: { createdAt: 'asc' } },
    )
    const links = await em.find(
      FreightDocumentLink,
      { ...scope, orderId: parsed.orderId, deletedAt: null },
      { orderBy: { createdAt: 'asc' } },
    )
    const attachmentIds = Array.from(new Set(rows.map((row) => row.attachmentId)))
    const attachments = attachmentIds.length > 0
      ? await em.getConnection().execute<AttachmentMetadataRow[]>(
        `select id, file_name, mime_type, file_size from attachments
         where id in (${attachmentIds.map(() => '?').join(', ')})
           and tenant_id = ? and organization_id = ?`,
        [...attachmentIds, context.tenantId, context.organizationId],
      )
      : []
    const attachmentById = new Map(attachments.map((row) => [row.id, row]))
    return NextResponse.json({
      items: rows.map((row) => {
        const attachment = attachmentById.get(row.attachmentId)
        return {
          ...serializeExtraction(row),
          fileName: attachment?.file_name ?? null,
          mimeType: attachment?.mime_type ?? null,
          fileSize: attachment?.file_size ?? null,
        }
      }),
      links: links.map(serializeDocumentLink),
    })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    logger.error('freight_operations.extractions.list_failed', { err })
    return NextResponse.json({ error: 'Unable to load the document extractions.' }, { status: 500 })
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'List the document extractions of an order',
  methods: {
    GET: {
      summary: 'List extractions with attachment metadata and document links',
      responses: [{
        status: 200,
        description: 'Extractions and links',
        schema: z.object({
          items: z.array(z.record(z.string(), z.unknown())),
          links: z.array(z.record(z.string(), z.unknown())),
        }),
      }],
    },
  },
}

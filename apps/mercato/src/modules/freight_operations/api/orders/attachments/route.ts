import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { runRouteMutationGuards } from '@open-mercato/shared/lib/crud/route-mutation-guard'
import type { CommandBus } from '@open-mercato/shared/lib/commands'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { DOCUMENT_KINDS, FreightOrder } from '../../../data/entities'
import { resolveFreightActionContext } from '../../../lib/apiAction'
import { FREIGHT_ORDER_ENTITY_ID } from '../../../commands/entities'
import '../../../commands/extractions'

const logger = createLogger('freight_operations')

export const metadata = {
  path: '/freight_operations/orders/attachments',
  POST: { requireAuth: true, requireFeatures: ['freight.documents.manage'] },
}

const PARTITION_CODE = 'privateAttachments'
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
const MAX_FILE_BYTES = 10 * 1024 * 1024

type AttachmentServiceLike = {
  validateUpload(input: { contentLength?: string | null; fileName?: string; fileSize?: number }): void
  readUploadForm?(request: Request): Promise<FormData>
  createScoped(input: {
    tenantId: string
    organizationId: string
    entityId: string
    recordId: string
    partitionCode: string
    fileName: string
    declaredMimeType?: string | null
    buffer: Buffer
  }): Promise<{ id: string; url: string; fileName: string; mimeType: string; fileSize: number }>
}

const documentKindSchema = z.enum(DOCUMENT_KINDS)

export async function POST(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const userId = context.ctx.auth?.sub
    if (!userId) {
      return NextResponse.json({ error: context.translate('errors.unauthorized', 'Unauthorized') }, { status: 401 })
    }
    const attachmentService = context.ctx.container.resolve('attachmentService') as AttachmentServiceLike
    if (!attachmentService?.readUploadForm) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.document_upload_unavailable', 'Document uploads are unavailable.') },
        { status: 503 },
      )
    }
    attachmentService.validateUpload({ contentLength: req.headers.get('content-length') })
    const form = await attachmentService.readUploadForm(req)
    const orderId = String(form.get('orderId') ?? '')
    const parsedKind = documentKindSchema.safeParse(form.get('documentKind'))
    const reference = String(form.get('reference') ?? '').trim()
    const fileValue = form.get('file')
    if (!z.string().uuid().safeParse(orderId).success) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.order_id_required', 'Choose an order for the document.') },
        { status: 400 },
      )
    }
    if (!parsedKind.success) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.document_kind_required', 'Choose a document kind.') },
        { status: 400 },
      )
    }
    if (!fileValue || typeof fileValue === 'string') {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.document_file_required', 'Choose a file to upload.') },
        { status: 400 },
      )
    }
    if (fileValue.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.document_too_large', 'The file exceeds the 10 MB limit.') },
        { status: 413 },
      )
    }
    const mimeType = fileValue.type || 'application/octet-stream'
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.document_type', 'Only JPEG, PNG, WebP and PDF files are allowed.') },
        { status: 400 },
      )
    }

    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const order = await em.findOne(FreightOrder, {
      id: orderId,
      tenantId: context.tenantId,
      organizationId: context.organizationId,
      deletedAt: null,
    })
    if (!order) {
      return NextResponse.json({ error: context.translate('freight_operations.errors.order_not_found', 'Freight order not found.') }, { status: 404 })
    }
    if (order.orderType !== 'port_import') {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.not_port_order', 'Documents are only available for port-import orders.') },
        { status: 409 },
      )
    }
    if (order.closeStatus !== 'open' && order.closeStatus !== 'failed') {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.order_closed', 'A closed order cannot receive new documents.') },
        { status: 409 },
      )
    }

    const guarded = await runRouteMutationGuards({
      container: context.ctx.container,
      req,
      auth: { userId, tenantId: context.tenantId, organizationId: context.organizationId },
      input: {
        resourceKind: FREIGHT_ORDER_ENTITY_ID,
        resourceId: order.id,
        operation: 'update',
        mutationPayload: { documentUpload: true, documentKind: parsedKind.data },
      },
    })
    if (!guarded.ok) return guarded.response

    const attachment = await attachmentService.createScoped({
      tenantId: context.tenantId,
      organizationId: context.organizationId,
      entityId: FREIGHT_ORDER_ENTITY_ID,
      recordId: order.id,
      partitionCode: PARTITION_CODE,
      fileName: fileValue.name || 'document',
      declaredMimeType: mimeType,
      buffer: Buffer.from(await fileValue.arrayBuffer()),
    })

    const commandBus = context.ctx.container.resolve('commandBus') as CommandBus
    const { result } = await commandBus.execute<Record<string, unknown>, { extractionId: string }>(
      'freight_operations.extractions.create',
      {
        input: {
          orderId: order.id,
          attachmentId: attachment.id,
          documentKind: parsedKind.data,
          reference: reference || null,
        },
        ctx: context.ctx,
      },
    )
    await guarded.runAfterSuccess()
    return NextResponse.json({ ok: true, item: attachment, extractionId: result.extractionId })
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    logger.error('freight_operations.document_upload.failed', { err })
    return NextResponse.json({ error: 'Unable to upload the document' }, { status: 400 })
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Upload port-import documents for extraction',
  methods: {
    POST: {
      summary: 'Upload a B/L, shipping, carrier, yard or appointment invoice',
      requestBody: {
        contentType: 'multipart/form-data',
        schema: z.object({
          orderId: z.string().uuid(),
          documentKind: z.enum(DOCUMENT_KINDS),
          reference: z.string().optional(),
          file: z.unknown(),
        }),
      },
      responses: [{
        status: 200,
        description: 'Document uploaded and registered for extraction',
        schema: z.object({
          ok: z.boolean(),
          item: z.object({
            id: z.string().uuid(),
            url: z.string(),
            fileName: z.string(),
            mimeType: z.string(),
            fileSize: z.number(),
          }),
          extractionId: z.string().uuid(),
        }),
      }],
    },
  },
}

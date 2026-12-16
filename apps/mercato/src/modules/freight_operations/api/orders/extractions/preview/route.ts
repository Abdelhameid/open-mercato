import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { DOCUMENT_KINDS } from '../../../../data/entities'
import { resolveFreightActionContext } from '../../../../lib/apiAction'
import {
  extractDocumentFactsFromFile,
  isFreightExtractionNotConfiguredError,
  isFreightExtractionUnavailableError,
} from '../../../../lib/extraction/aiAssist'
import { normalizeExtractionData } from '../../../../lib/extraction/normalize'

const logger = createLogger('freight_operations')

export const metadata = {
  path: '/freight_operations/orders/extractions/preview',
  POST: { requireAuth: true, requireFeatures: ['freight.orders.manage'] },
}

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
const MAX_FILE_BYTES = 10 * 1024 * 1024

type AttachmentServiceLike = {
  validateUpload(input: { contentLength?: string | null; fileName?: string; fileSize?: number }): void
  readUploadForm?(request: Request): Promise<FormData>
}

function resolveExtractionConfidence(normalized: Record<string, unknown>): number | null {
  const value = normalized.confidence
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function resolveExtractionWarnings(normalized: Record<string, unknown>): string[] {
  const value = normalized.warnings
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
}

export async function POST(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    if (!context.ctx.auth?.sub) {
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
    const parsedKind = z.enum(DOCUMENT_KINDS).safeParse(form.get('documentKind') ?? 'bill_of_lading')
    if (!parsedKind.success) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.document_kind_required', 'Choose a document kind.') },
        { status: 400 },
      )
    }
    const fileValue = form.get('file')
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

    const kind = parsedKind.data
    const bytes = new Uint8Array(await fileValue.arrayBuffer())
    try {
      const result = await extractDocumentFactsFromFile({
        container: context.ctx.container,
        kind,
        fileName: fileValue.name || 'document',
        mimeType,
        data: bytes,
      })
      const normalized = normalizeExtractionData(kind, result.data) as Record<string, unknown>
      return NextResponse.json({
        ok: true,
        status: 'ok',
        source: 'ai',
        documentKind: kind,
        normalizedData: normalized,
        confidence: resolveExtractionConfidence(normalized),
        warnings: resolveExtractionWarnings(normalized),
      })
    } catch (err) {
      if (isFreightExtractionNotConfiguredError(err)) {
        return NextResponse.json({ ok: true, status: 'notConfigured', documentKind: kind })
      }
      if (isFreightExtractionUnavailableError(err)) {
        return NextResponse.json({
          ok: true,
          status: 'aiUnavailable',
          documentKind: kind,
          message: (err instanceof Error ? err.message : 'AI extraction failed').slice(0, 500),
        })
      }
      throw err
    }
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    logger.error('freight_operations.extraction.preview_failed', { err })
    return NextResponse.json({ error: 'Unable to extract the document facts' }, { status: 400 })
  }
}

const previewResponseSchema = z.object({
  ok: z.boolean(),
  status: z.enum(['ok', 'notConfigured', 'aiUnavailable']),
  source: z.literal('ai').optional(),
  documentKind: z.string().optional(),
  normalizedData: z.record(z.string(), z.unknown()).optional(),
  confidence: z.number().nullable().optional(),
  warnings: z.array(z.string()).optional(),
  message: z.string().optional(),
})

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Extract order facts from a bill of lading before the order exists',
  methods: {
    POST: {
      summary: 'Run stateless AI extraction on an uploaded document',
      requestBody: {
        contentType: 'multipart/form-data',
        schema: z.object({
          documentKind: z.enum(DOCUMENT_KINDS).optional(),
          file: z.unknown(),
        }),
      },
      responses: [{
        status: 200,
        description: 'Normalized extraction result',
        schema: previewResponseSchema,
      }],
    },
  },
}

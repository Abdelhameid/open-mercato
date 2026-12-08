import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { EntityManager } from '@mikro-orm/postgresql'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import type { CommandBus } from '@open-mercato/shared/lib/commands'
import { isCrudHttpError } from '@open-mercato/shared/lib/crud/errors'
import { runRouteMutationGuards } from '@open-mercato/shared/lib/crud/route-mutation-guard'
import { withScopedPayload } from '@open-mercato/shared/lib/api/scoped'
import type { AiChatRequestContext } from '@open-mercato/ai-assistant/modules/ai_assistant/lib/attachment-bridge-types'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { FreightDocumentExtraction } from '../../../../data/entities'
import { extractDocumentSchema } from '../../../../data/validators'
import { resolveFreightActionContext } from '../../../../lib/apiAction'
import {
  extractDocumentFacts,
  isFreightExtractionNotConfiguredError,
  isFreightExtractionUnavailableError,
} from '../../../../lib/extraction/aiAssist'
import { normalizeExtractionData } from '../../../../lib/extraction/normalize'
import { extractionSchemaForKind } from '../../../../lib/extraction/schemas'
import { FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/extractions'

const logger = createLogger('freight_operations')

export const metadata = {
  path: '/freight_operations/orders/extractions/extract',
  POST: { requireAuth: true, requireFeatures: ['freight.documents.manage'] },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function resolveExtractionConfidence(normalized: Record<string, unknown>): number | null {
  const value = normalized.confidence
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function resolveExtractionWarnings(normalized: Record<string, unknown>): string[] | null {
  const value = normalized.warnings
  if (!Array.isArray(value)) return null
  const warnings = value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
  return warnings.length > 0 ? warnings : null
}

function buildAiAuthContext(context: Awaited<ReturnType<typeof resolveFreightActionContext>>): AiChatRequestContext {
  const userId = context.ctx.auth?.sub
  if (!userId) throw new Error('[internal] missing user for document extraction')
  const auth = context.ctx.auth as Record<string, unknown> | undefined
  return {
    tenantId: context.tenantId,
    organizationId: context.organizationId,
    userId,
    features: [],
    isSuperAdmin: auth?.isSuperAdmin === true,
  }
}

export async function POST(req: Request) {
  try {
    const context = await resolveFreightActionContext(req)
    const userId = context.ctx.auth?.sub
    if (!userId) {
      return NextResponse.json({ error: context.translate('errors.unauthorized', 'Unauthorized') }, { status: 401 })
    }
    const raw = await req.json().catch(() => ({}))
    const parsed = extractDocumentSchema.parse(withScopedPayload(isRecord(raw) ? raw : {}, context.ctx, context.translate))
    const em = (context.ctx.container.resolve('em') as EntityManager).fork()
    const extraction = await em.findOne(FreightDocumentExtraction, {
      id: parsed.id,
      tenantId: context.tenantId,
      organizationId: context.organizationId,
      deletedAt: null,
    })
    if (!extraction) {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.extraction_not_found', 'Freight document extraction not found.') },
        { status: 404 },
      )
    }
    if (extraction.status === 'applied' || extraction.status === 'discarded') {
      return NextResponse.json(
        { error: context.translate('freight_operations.errors.extraction_locked', 'An applied or discarded extraction cannot change.') },
        { status: 409 },
      )
    }
    const guarded = await runRouteMutationGuards({
      container: context.ctx.container,
      req,
      auth: { userId, tenantId: context.tenantId, organizationId: context.organizationId },
      input: {
        resourceKind: FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
        resourceId: extraction.id,
        operation: 'update',
        mutationPayload: { extract: true, documentKind: extraction.documentKind },
      },
    })
    if (!guarded.ok) return guarded.response

    const commandBus = context.ctx.container.resolve('commandBus') as CommandBus
    const record = async (input: Record<string, unknown>) => {
      await commandBus.execute('freight_operations.extractions.record', {
        input: { id: extraction.id, ...input },
        ctx: context.ctx,
      })
    }

    if (parsed.manualData) {
      const schema = extractionSchemaForKind(extraction.documentKind)
      const manual = schema.safeParse(parsed.manualData)
      if (!manual.success) {
        return NextResponse.json({ error: 'Invalid input', details: manual.error.issues }, { status: 400 })
      }
      const normalized = normalizeExtractionData(extraction.documentKind, manual.data)
      await record({
        status: 'completed',
        source: 'manual',
        extractedData: manual.data,
        normalizedData: normalized,
        confidence: resolveExtractionConfidence(normalized as Record<string, unknown>),
        warnings: resolveExtractionWarnings(normalized as Record<string, unknown>),
      })
      await guarded.runAfterSuccess()
      return NextResponse.json({ ok: true, status: 'ok', source: 'manual', extractionId: extraction.id, normalizedData: normalized })
    }

    try {
      const result = await extractDocumentFacts({
        container: context.ctx.container,
        attachmentId: extraction.attachmentId,
        kind: extraction.documentKind,
        authContext: buildAiAuthContext(context),
      })
      const normalized = normalizeExtractionData(extraction.documentKind, result.data)
      await record({
        status: 'completed',
        source: 'ai',
        extractedData: result.data as Record<string, unknown>,
        normalizedData: normalized,
        confidence: resolveExtractionConfidence(normalized as Record<string, unknown>),
        warnings: resolveExtractionWarnings(normalized as Record<string, unknown>),
        model: result.model,
      })
      await guarded.runAfterSuccess()
      return NextResponse.json({ ok: true, status: 'ok', source: 'ai', extractionId: extraction.id, normalizedData: normalized })
    } catch (err) {
      if (isFreightExtractionNotConfiguredError(err)) {
        await record({ status: 'failed', errorCode: 'not_configured', errorMessage: 'AI extraction is not configured.' })
        return NextResponse.json({ ok: true, status: 'notConfigured', extractionId: extraction.id })
      }
      if (isFreightExtractionUnavailableError(err)) {
        await record({ status: 'failed', errorCode: 'ai_unavailable', errorMessage: (err instanceof Error ? err.message : 'AI extraction failed').slice(0, 500) })
        return NextResponse.json({ ok: true, status: 'aiUnavailable', extractionId: extraction.id })
      }
      throw err
    }
  } catch (err) {
    if (isCrudHttpError(err)) return NextResponse.json(err.body, { status: err.status })
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid input', details: err.issues }, { status: 400 })
    }
    logger.error('freight_operations.extraction.failed', { err })
    return NextResponse.json({ error: 'Unable to extract the document facts' }, { status: 400 })
  }
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Extract facts from an uploaded freight document',
  methods: {
    POST: {
      summary: 'Run AI extraction or supply reviewed manual facts',
      requestBody: { contentType: 'application/json', schema: extractDocumentSchema },
      responses: [{
        status: 200,
        description: 'Extraction result',
        schema: z.object({
          ok: z.boolean(),
          status: z.enum(['ok', 'notConfigured', 'aiUnavailable']),
          source: z.enum(['ai', 'manual']).optional(),
          extractionId: z.string().uuid(),
          normalizedData: z.record(z.string(), z.unknown()).optional(),
        }),
      }],
    },
  },
}

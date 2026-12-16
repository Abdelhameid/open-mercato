import { generateObject } from 'ai'
import type { AwilixContainer } from 'awilix'
import type { z } from 'zod'
import {
  AiModelFactoryError,
  createModelFactory,
  type AiModelFactory,
} from '@open-mercato/ai-assistant/modules/ai_assistant/lib/model-factory'
import {
  attachmentPartsToUiFileParts,
  resolveAttachmentParts,
} from '@open-mercato/ai-assistant/modules/ai_assistant/lib/attachment-parts'
import type { AiChatRequestContext } from '@open-mercato/ai-assistant/modules/ai_assistant/lib/attachment-bridge-types'
import { createLogger } from '@open-mercato/shared/lib/logger'
import { buildExtractionModelMessages } from './messages'
import { buildExtractionPrompt } from './prompts'
import {
  extractionSchemaForKind,
  type DocumentKind,
  type ExtractionData,
} from './schemas'

const logger = createLogger('freight_operations')
const MODULE_ID = 'freight_operations'
const AI_TIMEOUT_MS = 30_000
// Matches the upload route's 10 MB document limit. The shared helper defaults to
// 4 MB to stay safe across providers; freight B/L and invoice PDFs routinely
// exceed that, and the extraction providers accept inline documents above it.
const MAX_INLINE_ATTACHMENT_BYTES = 10 * 1024 * 1024

type GenerateObjectModel = Parameters<typeof generateObject>[0]['model']
type GenerateObjectMessages = NonNullable<Parameters<typeof generateObject>[0]['messages']>

export class FreightExtractionNotConfiguredError extends Error {
  constructor() {
    super('LLM not configured')
    this.name = 'FreightExtractionNotConfiguredError'
  }
}

export class FreightExtractionUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FreightExtractionUnavailableError'
  }
}

export function isFreightExtractionNotConfiguredError(err: unknown): boolean {
  if (err instanceof FreightExtractionNotConfiguredError) return true
  return typeof err === 'object' && err !== null
    && (err as { name?: unknown }).name === 'FreightExtractionNotConfiguredError'
}

export function isFreightExtractionUnavailableError(err: unknown): boolean {
  if (err instanceof FreightExtractionUnavailableError) return true
  return typeof err === 'object' && err !== null
    && (err as { name?: unknown }).name === 'FreightExtractionUnavailableError'
}

function isAiModelFactoryError(err: unknown): boolean {
  if (err instanceof AiModelFactoryError) return true
  return typeof err === 'object' && err !== null
    && (err as { name?: unknown }).name === 'AiModelFactoryError'
}

function resolveExtractionModel(container: AwilixContainer): GenerateObjectModel {
  let factory: AiModelFactory
  try {
    factory = createModelFactory(container)
  } catch {
    throw new FreightExtractionNotConfiguredError()
  }
  try {
    const resolution = factory.resolveModel({ moduleId: MODULE_ID })
    return resolution.model as GenerateObjectModel
  } catch (err) {
    if (isAiModelFactoryError(err)) throw new FreightExtractionNotConfiguredError()
    throw err
  }
}

async function withTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let handle: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    handle = setTimeout(() => reject(new Error(`[internal] freight extraction timed out after ${timeoutMs}ms`)), timeoutMs)
  })
  try {
    return await Promise.race([operation, timeout])
  } finally {
    if (handle) clearTimeout(handle)
  }
}

async function buildAttachmentMessages(input: {
  container: AwilixContainer
  attachmentId: string
  authContext: AiChatRequestContext
  prompt: string
}): Promise<GenerateObjectMessages> {
  const parts = await resolveAttachmentParts({
    attachmentIds: [input.attachmentId],
    authContext: input.authContext,
    acceptedMediaTypes: ['image', 'pdf'],
    container: input.container,
    maxInlineBytes: MAX_INLINE_ATTACHMENT_BYTES,
  })
  const fileParts = attachmentPartsToUiFileParts(parts)
  if (fileParts.length === 0) {
    const reason = parts.length > 0
      ? 'the file exceeds the 10 MB inline limit or could not be read from storage'
      : 'no readable attachment matched the caller scope'
    throw new FreightExtractionUnavailableError(`[internal] freight extraction attachment content unavailable: ${reason}`)
  }
  return buildExtractionModelMessages({
    prompt: input.prompt,
    attachmentId: input.attachmentId,
    fileParts,
  })
}

async function generateExtraction(input: {
  model: GenerateObjectModel
  kind: DocumentKind
  system: string
  messages: GenerateObjectMessages
}): Promise<{ data: ExtractionData; model: string | null }> {
  const schema = extractionSchemaForKind(input.kind) as z.ZodType<ExtractionData>
  try {
    const result = await withTimeout(
      generateObject({
        model: input.model,
        schema,
        system: input.system,
        messages: input.messages,
        temperature: 0,
      }),
      AI_TIMEOUT_MS,
    )
    return { data: result.object as ExtractionData, model: null }
  } catch (err) {
    if (isFreightExtractionUnavailableError(err)) throw err
    logger.warn('freight_operations.extraction.ai_failed', { err })
    throw new FreightExtractionUnavailableError(err instanceof Error ? err.message : '[internal] freight extraction failed')
  }
}

export async function extractDocumentFacts(input: {
  container: AwilixContainer
  attachmentId: string
  kind: DocumentKind
  authContext: AiChatRequestContext
}): Promise<{ data: ExtractionData; model: string | null }> {
  const model = resolveExtractionModel(input.container)
  const { system, prompt } = buildExtractionPrompt(input.kind)
  const messages = await buildAttachmentMessages({
    container: input.container,
    attachmentId: input.attachmentId,
    authContext: input.authContext,
    prompt,
  })
  return generateExtraction({ model, kind: input.kind, system, messages })
}

/**
 * Stateless extraction for files uploaded straight from a form. The bytes ride
 * inline (same 10 MB ceiling as the order document pipeline) and nothing is
 * written to the attachment or extraction tables, so a create form can prefill
 * before the order exists.
 */
export async function extractDocumentFactsFromFile(input: {
  container: AwilixContainer
  kind: DocumentKind
  fileName: string
  mimeType: string
  data: Uint8Array
}): Promise<{ data: ExtractionData; model: string | null }> {
  const model = resolveExtractionModel(input.container)
  if (input.data.byteLength === 0) {
    throw new FreightExtractionUnavailableError('[internal] freight extraction file is empty')
  }
  if (input.data.byteLength > MAX_INLINE_ATTACHMENT_BYTES) {
    throw new FreightExtractionUnavailableError('[internal] freight extraction file exceeds the 10 MB inline limit')
  }
  const { system, prompt } = buildExtractionPrompt(input.kind)
  const base64 = Buffer.from(input.data).toString('base64')
  const fileParts = [{
    type: 'file' as const,
    mediaType: input.mimeType,
    filename: input.fileName,
    url: `data:${input.mimeType};base64,${base64}`,
  }]
  const messages = await buildExtractionModelMessages({
    prompt,
    attachmentId: `upload:${input.fileName}`,
    fileParts,
  })
  return generateExtraction({ model, kind: input.kind, system, messages })
}

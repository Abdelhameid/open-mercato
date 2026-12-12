import { convertToModelMessages, type UIMessage } from 'ai'
import type { attachmentPartsToUiFileParts } from '@open-mercato/ai-assistant/modules/ai_assistant/lib/attachment-parts'

export type ExtractionModelMessages = Awaited<ReturnType<typeof convertToModelMessages>>

export async function buildExtractionModelMessages(input: {
  prompt: string
  attachmentId: string
  fileParts: ReturnType<typeof attachmentPartsToUiFileParts>
}): Promise<ExtractionModelMessages> {
  const uiMessage = {
    id: `freight-extraction-${input.attachmentId}`,
    role: 'user' as const,
    parts: [
      { type: 'text' as const, text: input.prompt },
      ...input.fileParts,
    ],
  }
  // generateObject validates `messages` against the ModelMessage schema, so UI
  // file parts (which carry `url`) must be converted before they reach the SDK.
  return convertToModelMessages([uiMessage as UIMessage])
}

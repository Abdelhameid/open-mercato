import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { applyExtractionSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/extractions'

export const metadata = {
  path: '/freight_operations/orders/extractions/apply',
  POST: { requireAuth: true, requireFeatures: ['freight.documents.manage'] },
}

type ApplyResult = {
  extractionId: string
  applied: {
    fields: string[]
    containersAdded: number
    containersUpdated: number
    expensesCreated: number
    expensesSkipped: number
    warnings: string[]
  }
}

export async function POST(req: Request) {
  return executeFreightAction<ApplyResult>(req, {
    parse: (raw) => applyExtractionSchema.parse(raw),
    resourceKind: FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.extractions.apply',
    errorMessageKey: 'extraction_apply_failed',
    errorFallback: 'Unable to apply the extracted facts.',
    toResponse: (result) => ({
      extractionId: result.extractionId,
      applied: result.applied,
    }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Apply reviewed document facts to the order',
  methods: {
    POST: {
      summary: 'Write B/L fields and containers or create expenses from invoice lines',
      requestBody: { contentType: 'application/json', schema: applyExtractionSchema },
      responses: [{
        status: 200,
        description: 'Facts applied',
        schema: z.object({
          ok: z.boolean(),
          extractionId: z.string().uuid(),
          applied: z.object({
            fields: z.array(z.string()),
            containersAdded: z.number(),
            containersUpdated: z.number(),
            expensesCreated: z.number(),
            expensesSkipped: z.number(),
            warnings: z.array(z.string()),
          }),
        }),
      }],
    },
  },
}

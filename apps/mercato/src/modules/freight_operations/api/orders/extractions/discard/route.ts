import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { extractionActionSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/extractions'

export const metadata = {
  path: '/freight_operations/orders/extractions/discard',
  POST: { requireAuth: true, requireFeatures: ['freight.documents.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<{ extractionId: string }>(req, {
    parse: (raw) => extractionActionSchema.parse(raw),
    resourceKind: FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID,
    resourceId: (input) => String(input.id),
    operation: 'delete',
    commandId: 'freight_operations.extractions.discard',
    errorMessageKey: 'extraction_discard_failed',
    errorFallback: 'Unable to discard the extraction.',
    toResponse: (result) => ({ extractionId: result.extractionId }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Discard a document extraction',
  methods: {
    POST: {
      summary: 'Mark an unapplied extraction as discarded',
      requestBody: { contentType: 'application/json', schema: extractionActionSchema },
      responses: [{
        status: 200,
        description: 'Extraction discarded',
        schema: z.object({ ok: z.boolean(), extractionId: z.string().uuid() }),
      }],
    },
  },
}

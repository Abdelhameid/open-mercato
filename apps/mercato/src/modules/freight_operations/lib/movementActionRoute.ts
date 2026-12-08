import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { executeFreightAction } from './apiAction'
import { FREIGHT_ORDER_MOVEMENT_ENTITY_ID } from '../commands/entities'
import '../commands/movements'

export function createMovementActionRoute(config: {
  commandId: string
  schema: z.ZodTypeAny
  errorKey: string
  errorFallback: string
  summary: string
}) {
  const POST = (req: Request) =>
    executeFreightAction<{ movementId: string }>(req, {
      parse: (raw) => config.schema.parse(raw) as Record<string, unknown>,
      resourceKind: FREIGHT_ORDER_MOVEMENT_ENTITY_ID,
      resourceId: (input) => String(input.id),
      commandId: config.commandId,
      errorMessageKey: config.errorKey,
      errorFallback: config.errorFallback,
      toResponse: (result) => ({ movementId: result.movementId }),
    })

  const openApi: OpenApiRouteDoc = {
    tag: 'Freight Operations',
    summary: config.summary,
    methods: {
      POST: {
        summary: config.summary,
        requestBody: { contentType: 'application/json', schema: config.schema },
        responses: [{
          status: 200,
          description: 'Movement updated',
          schema: z.object({ ok: z.boolean(), movementId: z.string().uuid() }),
        }],
      },
    },
  }

  return { POST, openApi }
}

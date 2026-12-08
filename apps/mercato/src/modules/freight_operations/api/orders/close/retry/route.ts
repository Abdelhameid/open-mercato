import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { orderActionSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_ORDER_ENTITY_ID } from '../../../../commands/entities'
import type { CloseOrderResult } from '../../../../commands/closing'
import '../../../../commands/closing'

export const metadata = {
  path: '/freight_operations/orders/close/retry',
  POST: { requireAuth: true, requireFeatures: ['freight.orders.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<CloseOrderResult>(req, {
    parse: (raw) => orderActionSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.orders.close',
    errorMessageKey: 'close_retry_failed',
    errorFallback: 'Unable to retry the close.',
    toResponse: (result) => result as unknown as Record<string, unknown>,
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Retry a failed port-import close',
  methods: {
    POST: {
      summary: 'Retry the close; deterministic artifacts are adopted instead of duplicated',
      requestBody: { contentType: 'application/json', schema: orderActionSchema },
      responses: [{
        status: 200,
        description: 'Order closed',
        schema: z.object({
          ok: z.boolean(),
          orderId: z.string().uuid(),
          closeStatus: z.literal('closed'),
          salesInvoiceId: z.string().uuid(),
          warnings: z.array(z.string()),
        }),
      }],
    },
  },
}

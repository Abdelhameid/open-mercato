import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { orderActionSchema } from '../../../data/validators'
import { executeFreightAction } from '../../../lib/apiAction'
import { FREIGHT_ORDER_ENTITY_ID } from '../../../commands/entities'
import type { CloseOrderResult } from '../../../commands/closing'
import '../../../commands/closing'

export const metadata = {
  path: '/freight_operations/orders/close',
  POST: { requireAuth: true, requireFeatures: ['freight.orders.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<CloseOrderResult>(req, {
    parse: (raw) => orderActionSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.orders.close',
    errorMessageKey: 'close_failed',
    errorFallback: 'Unable to close the order.',
    toResponse: (result) => result as unknown as Record<string, unknown>,
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Close a port-import order',
  methods: {
    POST: {
      summary: 'Run the close: sales invoice, AP drafts, HR commissions and conditional GL post',
      requestBody: { contentType: 'application/json', schema: orderActionSchema },
      responses: [{
        status: 200,
        description: 'Order closed',
        schema: z.object({
          ok: z.boolean(),
          orderId: z.string().uuid(),
          closeStatus: z.literal('closed'),
          salesOrderId: z.string().uuid(),
          salesInvoiceId: z.string().uuid(),
          salesInvoiceNumber: z.string().nullable(),
          apInvoiceIds: z.array(z.string().uuid()),
          hrIncentiveIds: z.array(z.string().uuid()),
          warnings: z.array(z.string()),
        }),
      }],
    },
  },
}

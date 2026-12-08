import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { commissionRecomputeSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_ORDER_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/commissions'

export const metadata = {
  path: '/freight_operations/orders/commissions/recompute',
  POST: { requireAuth: true, requireFeatures: ['freight.commissions.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<{ voided: number; accrued: number }>(req, {
    parse: (raw) => commissionRecomputeSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_ENTITY_ID,
    resourceId: (input) => String(input.orderId),
    commandId: 'freight_operations.commissions.recompute_order',
    errorMessageKey: 'commission_recompute_failed',
    errorFallback: 'Unable to recompute the commissions.',
    toResponse: (result, input) => ({
      orderId: String(input.orderId),
      voided: result.voided,
      accrued: result.accrued,
    }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Recompute the driver commissions of an open order',
  methods: {
    POST: {
      summary: 'Void the live accruals and re-accrue from the completed movements',
      requestBody: { contentType: 'application/json', schema: commissionRecomputeSchema },
      responses: [{
        status: 200,
        description: 'Recomputed',
        schema: z.object({
          ok: z.boolean(),
          orderId: z.string().uuid(),
          voided: z.number(),
          accrued: z.number(),
        }),
      }],
    },
  },
}

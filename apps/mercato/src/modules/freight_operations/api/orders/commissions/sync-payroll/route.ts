import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { commissionSyncPayrollSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_ORDER_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/commissions'

export const metadata = {
  path: '/freight_operations/orders/commissions/sync-payroll',
  POST: { requireAuth: true, requireFeatures: ['freight.commissions.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<{ updated: number }>(req, {
    parse: (raw) => commissionSyncPayrollSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_ENTITY_ID,
    resourceId: (input) => String(input.orderId),
    commandId: 'freight_operations.commissions.sync_payroll',
    errorMessageKey: 'commission_sync_failed',
    errorFallback: 'Unable to sync the commissions with payroll.',
    toResponse: (result, input) => ({ orderId: String(input.orderId), updated: result.updated }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Refresh the payroll status of an order’s commissions',
  methods: {
    POST: {
      summary: 'Read the linked HR incentives and update included/paid accruals',
      requestBody: { contentType: 'application/json', schema: commissionSyncPayrollSchema },
      responses: [{
        status: 200,
        description: 'Synced',
        schema: z.object({ ok: z.boolean(), orderId: z.string().uuid(), updated: z.number() }),
      }],
    },
  },
}

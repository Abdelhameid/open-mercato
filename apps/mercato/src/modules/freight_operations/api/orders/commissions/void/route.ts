import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { commissionVoidSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_COMMISSION_ACCRUAL_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/commissions'

export const metadata = {
  path: '/freight_operations/orders/commissions/void',
  POST: { requireAuth: true, requireFeatures: ['freight.commissions.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<{ accrualId: string }>(req, {
    parse: (raw) => commissionVoidSchema.parse(raw),
    resourceKind: FREIGHT_COMMISSION_ACCRUAL_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.commissions.void',
    errorMessageKey: 'commission_void_failed',
    errorFallback: 'Unable to void the commission.',
    toResponse: (result) => ({ accrualId: result.accrualId }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Void a driver commission accrual',
  methods: {
    POST: {
      summary: 'Void an accrual that has not been sent to payroll',
      requestBody: { contentType: 'application/json', schema: commissionVoidSchema },
      responses: [{
        status: 200,
        description: 'Accrual voided',
        schema: z.object({ ok: z.boolean(), accrualId: z.string().uuid() }),
      }],
    },
  },
}

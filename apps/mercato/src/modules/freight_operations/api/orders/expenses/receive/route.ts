import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { expenseActionSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_ORDER_EXPENSE_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/expenses'

export const metadata = {
  path: '/freight_operations/orders/expenses/receive',
  POST: { requireAuth: true, requireFeatures: ['freight.expenses.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<{ expenseId: string }>(req, {
    parse: (raw) => expenseActionSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.expenses.receive',
    errorMessageKey: 'expense_receive_failed',
    errorFallback: 'Unable to receive the expense.',
    toResponse: (result) => ({ expenseId: result.expenseId }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Mark a planned expense as received',
  methods: {
    POST: {
      summary: 'Receive an expense after the service or invoice is confirmed',
      requestBody: { contentType: 'application/json', schema: expenseActionSchema },
      responses: [{
        status: 200,
        description: 'Expense received',
        schema: z.object({ ok: z.boolean(), expenseId: z.string().uuid() }),
      }],
    },
  },
}

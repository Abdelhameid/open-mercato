import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { expenseActionSchema } from '../../../../data/validators'
import { executeFreightAction } from '../../../../lib/apiAction'
import { FREIGHT_ORDER_EXPENSE_ENTITY_ID } from '../../../../commands/entities'
import '../../../../commands/expenses'

export const metadata = {
  path: '/freight_operations/orders/expenses/void',
  POST: { requireAuth: true, requireFeatures: ['freight.expenses.manage'] },
}

export async function POST(req: Request) {
  return executeFreightAction<{ expenseId: string }>(req, {
    parse: (raw) => expenseActionSchema.parse(raw),
    resourceKind: FREIGHT_ORDER_EXPENSE_ENTITY_ID,
    resourceId: (input) => String(input.id),
    commandId: 'freight_operations.expenses.void',
    errorMessageKey: 'expense_void_failed',
    errorFallback: 'Unable to void the expense.',
    toResponse: (result) => ({ expenseId: result.expenseId }),
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Void a planned or received expense',
  methods: {
    POST: {
      summary: 'Void an expense so it is excluded from billing and costs',
      requestBody: { contentType: 'application/json', schema: expenseActionSchema },
      responses: [{
        status: 200,
        description: 'Expense voided',
        schema: z.object({ ok: z.boolean(), expenseId: z.string().uuid() }),
      }],
    },
  },
}

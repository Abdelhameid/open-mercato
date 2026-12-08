import { movementActionSchema } from '../../../../data/validators'
import { createMovementActionRoute } from '../../../../lib/movementActionRoute'

export const metadata = {
  path: '/freight_operations/orders/movements/reopen',
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const route = createMovementActionRoute({
  commandId: 'freight_operations.movements.reopen',
  schema: movementActionSchema,
  errorKey: 'movement_reopen_failed',
  errorFallback: 'Unable to reopen the movement.',
  summary: 'Reopen a completed movement before the order is closed',
})

export const POST = route.POST
export const openApi = route.openApi

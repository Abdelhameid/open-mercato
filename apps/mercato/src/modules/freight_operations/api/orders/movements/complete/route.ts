import { movementActionSchema } from '../../../../data/validators'
import { createMovementActionRoute } from '../../../../lib/movementActionRoute'

export const metadata = {
  path: '/freight_operations/orders/movements/complete',
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const route = createMovementActionRoute({
  commandId: 'freight_operations.movements.complete',
  schema: movementActionSchema,
  errorKey: 'movement_complete_failed',
  errorFallback: 'Unable to complete the movement.',
  summary: 'Complete a delivered movement',
})

export const POST = route.POST
export const openApi = route.openApi

import { movementActionSchema } from '../../../../data/validators'
import { createMovementActionRoute } from '../../../../lib/movementActionRoute'

export const metadata = {
  path: '/freight_operations/orders/movements/cancel',
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const route = createMovementActionRoute({
  commandId: 'freight_operations.movements.cancel',
  schema: movementActionSchema,
  errorKey: 'movement_cancel_failed',
  errorFallback: 'Unable to cancel the movement.',
  summary: 'Cancel a planned or assigned movement',
})

export const POST = route.POST
export const openApi = route.openApi

import { deliverMovementSchema } from '../../../../data/validators'
import { createMovementActionRoute } from '../../../../lib/movementActionRoute'

export const metadata = {
  path: '/freight_operations/orders/movements/deliver',
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const route = createMovementActionRoute({
  commandId: 'freight_operations.movements.deliver',
  schema: deliverMovementSchema,
  errorKey: 'movement_deliver_failed',
  errorFallback: 'Unable to deliver the movement.',
  summary: 'Record the delivery and POD of a movement',
})

export const POST = route.POST
export const openApi = route.openApi

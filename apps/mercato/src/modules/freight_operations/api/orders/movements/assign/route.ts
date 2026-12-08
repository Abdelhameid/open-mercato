import { assignMovementSchema } from '../../../../data/validators'
import { createMovementActionRoute } from '../../../../lib/movementActionRoute'

export const metadata = {
  path: '/freight_operations/orders/movements/assign',
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const route = createMovementActionRoute({
  commandId: 'freight_operations.movements.assign',
  schema: assignMovementSchema,
  errorKey: 'movement_assign_failed',
  errorFallback: 'Unable to assign the movement.',
  summary: 'Assign an own-fleet or subcontracted resource to a movement',
})

export const POST = route.POST
export const openApi = route.openApi

import { movementActionSchema } from '../../../../data/validators'
import { createMovementActionRoute } from '../../../../lib/movementActionRoute'

export const metadata = {
  path: '/freight_operations/orders/movements/start',
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const route = createMovementActionRoute({
  commandId: 'freight_operations.movements.start',
  schema: movementActionSchema,
  errorKey: 'movement_start_failed',
  errorFallback: 'Unable to start the movement.',
  summary: 'Start an assigned movement',
})

export const POST = route.POST
export const openApi = route.openApi

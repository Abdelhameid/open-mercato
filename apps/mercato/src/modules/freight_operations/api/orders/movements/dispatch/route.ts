import { movementActionSchema } from '../../../../data/validators'
import { createMovementActionRoute } from '../../../../lib/movementActionRoute'

export const metadata = {
  path: '/freight_operations/orders/movements/dispatch',
  POST: { requireAuth: true, requireFeatures: ['freight.movements.manage'] },
}

const route = createMovementActionRoute({
  commandId: 'freight_operations.movements.dispatch',
  schema: movementActionSchema,
  errorKey: 'movement_dispatch_failed',
  errorFallback: 'Unable to dispatch the movement.',
  summary: 'Dispatch an assigned movement',
})

export const POST = route.POST
export const openApi = route.openApi

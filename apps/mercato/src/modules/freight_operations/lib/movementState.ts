import type { MovementStatus, OrderStatus } from '../data/entities'

export type MovementStatusSnapshot = {
  status: MovementStatus
}

export type DerivedOrderStatus = Extract<
  OrderStatus,
  'confirmed' | 'assigned' | 'in_transit' | 'delivered' | 'completed'
>

const ACTIVE_STATUSES = new Set<MovementStatus>(['planned', 'assigned', 'in_transit', 'delivered', 'completed'])

export function activeMovements<T extends MovementStatusSnapshot>(movements: T[]): T[] {
  return movements.filter((movement) => ACTIVE_STATUSES.has(movement.status))
}

export function isOrderCompletable(movements: MovementStatusSnapshot[]): boolean {
  const active = activeMovements(movements)
  return active.length > 0 && active.every((movement) => movement.status === 'completed')
}

/**
 * Derive the order's headline status from its movement set. The order is a
 * roll-up of execution, not an independently edited state, so every movement
 * transition recomputes it. A cancelled-only set falls back to `confirmed`.
 */
export function deriveOrderStatusFromMovements(
  movements: MovementStatusSnapshot[],
): DerivedOrderStatus | null {
  const active = activeMovements(movements)
  if (active.length === 0) return null
  if (active.every((movement) => movement.status === 'completed')) return 'completed'
  if (active.every((movement) => movement.status === 'delivered' || movement.status === 'completed')) {
    return 'delivered'
  }
  if (active.some((movement) => movement.status === 'in_transit')) return 'in_transit'
  if (active.some((movement) => movement.status === 'assigned')) return 'assigned'
  return 'confirmed'
}

export function movementHasPod(movement: {
  podDocumentId?: string | null
  podReference?: string | null
}): boolean {
  return Boolean(movement.podDocumentId || movement.podReference)
}

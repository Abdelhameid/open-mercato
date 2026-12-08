import {
  activeMovements,
  deriveOrderStatusFromMovements,
  isOrderCompletable,
  movementHasPod,
} from '../movementState'

describe('movement order roll-up', () => {
  it('derives each execution stage from the active movement set', () => {
    expect(deriveOrderStatusFromMovements([{ status: 'planned' }, { status: 'planned' }])).toBe('confirmed')
    expect(deriveOrderStatusFromMovements([{ status: 'assigned' }, { status: 'planned' }])).toBe('assigned')
    expect(deriveOrderStatusFromMovements([{ status: 'in_transit' }, { status: 'assigned' }])).toBe('in_transit')
    expect(deriveOrderStatusFromMovements([{ status: 'delivered' }, { status: 'completed' }])).toBe('delivered')
    expect(deriveOrderStatusFromMovements([{ status: 'completed' }, { status: 'completed' }])).toBe('completed')
  })

  it('ignores cancelled movements and returns null when none are active', () => {
    expect(activeMovements([{ status: 'cancelled' }, { status: 'planned' }])).toHaveLength(1)
    expect(deriveOrderStatusFromMovements([{ status: 'cancelled' }])).toBeNull()
    expect(deriveOrderStatusFromMovements([])).toBeNull()
  })

  it('marks the order completable only when every active movement is completed', () => {
    expect(isOrderCompletable([{ status: 'completed' }, { status: 'completed' }])).toBe(true)
    expect(isOrderCompletable([{ status: 'completed' }, { status: 'delivered' }])).toBe(false)
    expect(isOrderCompletable([{ status: 'cancelled' }])).toBe(false)
  })

  it('detects a movement POD reference or document', () => {
    expect(movementHasPod({ podReference: 'POD-1' })).toBe(true)
    expect(movementHasPod({ podDocumentId: '00000000-0000-0000-0000-000000000001' })).toBe(true)
    expect(movementHasPod({})).toBe(false)
  })
})

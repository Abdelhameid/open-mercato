import { buildCloseInvoiceDraft } from '../closing'
import type { FreightOrder, FreightOrderExpense } from '../../data/entities'

function order(overrides: Partial<FreightOrder> = {}): FreightOrder {
  return {
    id: 'order-1',
    orderNumber: 'FP-1',
    cargoDescription: 'Cargo',
    pickupLocation: 'Port',
    dropoffLocation: 'Yard',
    catalogProductId: null,
    agreedAmountNet: '2000',
    adjustmentAmountNet: null,
    vatRate: '15',
    ...overrides,
  } as FreightOrder
}

function expense(overrides: Partial<FreightOrderExpense> = {}): FreightOrderExpense {
  return {
    id: 'expense-1',
    kind: 'yard_storage',
    description: 'Yard storage',
    reference: null,
    status: 'received',
    isBillable: true,
    netAmount: '400',
    customerChargeNet: '500',
    vatRate: '15',
    ...overrides,
  } as FreightOrderExpense
}

describe('close invoice draft', () => {
  it('splits the order amount into the freight line and billable expense lines', () => {
    const draft = buildCloseInvoiceDraft(order(), [expense()], 'Freight transport {orderNumber}')
    expect(draft.lines).toHaveLength(2)
    expect(draft.lines[0]).toMatchObject({ name: 'Freight transport FP-1', totalNetAmount: '1500.00' })
    expect(draft.lines[1]).toMatchObject({ name: 'Yard storage', totalNetAmount: '500.00' })
    expect(draft).toMatchObject({
      subtotalNetAmount: '2000.00',
      taxTotalAmount: '300.00',
      grandTotalGrossAmount: '2300.00',
    })
  })

  it('uses the customer charge when set and ignores non-billable or void expenses', () => {
    const draft = buildCloseInvoiceDraft(order(), [
      expense({ customerChargeNet: '650' }),
      expense({ id: 'not-billable', isBillable: false }),
      expense({ id: 'void', status: 'void', customerChargeNet: '999' }),
    ], 'Freight {orderNumber}')
    expect(draft.lines).toHaveLength(2)
    expect(draft.lines[1]?.totalNetAmount).toBe('650.00')
    expect(draft.subtotalNetAmount).toBe('2000.00')
  })

  it('keeps the freight line at zero when charges exceed the order amount', () => {
    const draft = buildCloseInvoiceDraft(order({ agreedAmountNet: '300' }), [expense({ customerChargeNet: '500' })], 'Freight {orderNumber}')
    expect(draft.lines[0]?.totalNetAmount).toBe('0.00')
    expect(draft.subtotalNetAmount).toBe('500.00')
  })
})

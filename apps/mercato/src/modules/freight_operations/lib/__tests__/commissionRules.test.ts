import { selectCommissionRule, type CommissionRuleCandidate, type CommissionMatchFacts } from '../commissionRules'

const facts: CommissionMatchFacts = {
  customerId: 'customer-1',
  legType: 'port_to_yard',
  portOfLoadingId: 'port-jed',
  portOfDischargeId: null,
  origin: 'Jeddah Islamic Port',
  destination: 'Jeddah Yard',
  vehicleTypeId: 'vehicle-truck',
  equipmentType: 'flatbed',
  movementDate: new Date('2026-12-01T08:00:00.000Z'),
  currencyCode: 'SAR',
}

function rule(overrides: Partial<CommissionRuleCandidate> = {}): CommissionRuleCandidate {
  return {
    id: 'rule-base',
    code: 'BASE',
    name: 'Base rule',
    isActive: true,
    priority: 100,
    basis: 'per_movement',
    rateAmount: '50',
    currencyCode: 'SAR',
    includeBillableExpensesInRevenue: false,
    ...overrides,
  }
}

describe('commission rule matching', () => {
  it('returns null when no rule matches', () => {
    expect(selectCommissionRule([], facts)).toBeNull()
    expect(selectCommissionRule([
      rule({ currencyCode: 'USD' }),
      rule({ isActive: false }),
      rule({ legType: 'port_to_destination' }),
      rule({ customerId: 'customer-2' }),
    ], facts)).toBeNull()
  })

  it('matches any rule without discriminator columns', () => {
    expect(selectCommissionRule([rule()], facts)?.code).toBe('BASE')
  })

  it('prefers the rule with the highest specificity score', () => {
    const generic = rule({ id: 'generic', code: 'GENERIC' })
    const customer = rule({ id: 'customer', code: 'CUSTOMER', customerId: 'customer-1' })
    const full = rule({
      id: 'full',
      code: 'FULL',
      customerId: 'customer-1',
      legType: 'port_to_yard',
      portOfLoadingId: 'port-jed',
      originText: 'jeddah islamic port',
    })
    expect(selectCommissionRule([generic, customer, full], facts)?.code).toBe('FULL')
  })

  it('prefers the lower priority number when specificity ties', () => {
    const high = rule({ id: 'high', code: 'HIGH', priority: 200 })
    const low = rule({ id: 'low', code: 'LOW', priority: 10 })
    expect(selectCommissionRule([high, low], facts)?.code).toBe('LOW')
  })

  it('prefers the newest effective-from date when specificity and priority tie', () => {
    const older = rule({ id: 'older', code: 'OLDER', effectiveFrom: '2026-01-01' })
    const newer = rule({ id: 'newer', code: 'NEWER', effectiveFrom: '2026-10-01' })
    expect(selectCommissionRule([older, newer], facts)?.code).toBe('NEWER')
  })

  it('falls back to the id ordering for a stable deterministic winner', () => {
    const left = rule({ id: 'rule-a', code: 'A' })
    const right = rule({ id: 'rule-b', code: 'B' })
    expect(selectCommissionRule([right, left], facts)?.code).toBe('A')
    expect(selectCommissionRule([left, right], facts)?.code).toBe('A')
  })

  it('rejects rules outside their effective window', () => {
    expect(selectCommissionRule([
      rule({ code: 'ENDED', effectiveTo: '2026-11-30' }),
    ], facts)).toBeNull()
    expect(selectCommissionRule([
      rule({ code: 'FUTURE', effectiveFrom: '2026-12-02' }),
    ], facts)).toBeNull()
  })

  it('matches port, text, vehicle and equipment discriminators case-insensitively for text', () => {
    expect(selectCommissionRule([
      rule({ code: 'PORT', portOfLoadingId: 'port-other' }),
    ], facts)).toBeNull()
    expect(selectCommissionRule([
      rule({ code: 'ORIGIN', originText: 'Dammam' }),
    ], facts)).toBeNull()
    expect(selectCommissionRule([
      rule({ code: 'DEST', destinationText: 'JEDDAH YARD' }),
    ], facts)?.code).toBe('DEST')
    expect(selectCommissionRule([
      rule({ code: 'VEHICLE', vehicleTypeId: 'vehicle-other' }),
    ], facts)).toBeNull()
    expect(selectCommissionRule([
      rule({ code: 'EQUIP', equipmentType: 'reefer' }),
    ], facts)).toBeNull()
  })
})

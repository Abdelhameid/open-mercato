import { computeCommissionAmount, computeCommissionBasisQuantity } from '../commissionMath'

describe('commission math', () => {
  it('pays a flat rate per movement', () => {
    expect(computeCommissionAmount({ basis: 'per_movement', rateAmount: '75.5' })).toBe('75.50')
  })

  it('pays a fixed amount per order', () => {
    expect(computeCommissionAmount({ basis: 'fixed_per_order', rateAmount: '300' })).toBe('300.00')
  })

  it('multiplies a per-km rate by the movement distance', () => {
    expect(computeCommissionAmount({
      basis: 'per_km',
      rateAmount: '1.25',
      distanceKm: '120.5',
    })).toBe('150.63')
  })

  it('converts billable kilograms to tons for per-ton rules', () => {
    expect(computeCommissionBasisQuantity({
      basis: 'per_ton',
      rateAmount: '20',
      billableWeightKg: '23900',
    })).toBe('23.9000')
    expect(computeCommissionAmount({
      basis: 'per_ton',
      rateAmount: '20',
      billableWeightKg: '23900',
    })).toBe('478.00')
  })

  it('applies percentage-of-revenue rates to the order revenue', () => {
    expect(computeCommissionAmount({
      basis: 'percentage_of_revenue',
      rateAmount: '2.5',
      revenueNet: '4800',
    })).toBe('120.00')
  })

  it('clamps below the minimum and above the maximum', () => {
    expect(computeCommissionAmount({
      basis: 'per_movement',
      rateAmount: '10',
      minimumAmount: '50',
    })).toBe('50.00')
    expect(computeCommissionAmount({
      basis: 'per_km',
      rateAmount: '2',
      distanceKm: '900',
      maximumAmount: '800',
    })).toBe('800.00')
  })

  it('keeps the computed amount when it falls inside the bounds', () => {
    expect(computeCommissionAmount({
      basis: 'per_movement',
      rateAmount: '80',
      minimumAmount: '50',
      maximumAmount: '100',
    })).toBe('80.00')
  })

  it('never returns a negative amount', () => {
    expect(computeCommissionAmount({
      basis: 'per_km',
      rateAmount: '-2',
      distanceKm: '10',
    })).toBe('0.00')
  })

  it('treats missing facts as zero quantities', () => {
    expect(computeCommissionBasisQuantity({ basis: 'per_km', rateAmount: '1' })).toBe('0.0000')
    expect(computeCommissionAmount({ basis: 'percentage_of_revenue', rateAmount: '5' })).toBe('0.00')
  })
})

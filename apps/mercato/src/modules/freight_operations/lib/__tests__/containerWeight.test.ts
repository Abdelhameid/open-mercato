import {
  computeBillableWeightKg,
  computeContainerPayloadKg,
  roundWeight,
  sumContainerTareKg,
  weightToString,
} from '../containerWeight'

describe('container weight math', () => {
  it('sums positive container tare weights and ignores blanks', () => {
    expect(sumContainerTareKg([
      { tareWeightKg: '2200' },
      { tareWeightKg: '3700.5' },
      { tareWeightKg: null },
      { tareWeightKg: '' },
    ])).toBe('5900.500')
  })

  it('derives the billable weight from cargo plus tare when tare is included', () => {
    expect(computeBillableWeightKg({
      shipmentWeightKg: '18000',
      containerTareTotalKg: '5900.5',
      includeContainerTare: true,
    })).toBe('23900.500')
  })

  it('excludes tare when the order disables it', () => {
    expect(computeBillableWeightKg({
      shipmentWeightKg: '18000',
      containerTareTotalKg: '5900.5',
      includeContainerTare: false,
    })).toBe('18000.000')
  })

  it('lets an explicit override win over the derived weight', () => {
    expect(computeBillableWeightKg({
      shipmentWeightKg: '18000',
      containerTareTotalKg: '5900.5',
      includeContainerTare: true,
      overrideKg: '20000',
    })).toBe('20000.000')
  })

  it('returns null when there is no shipment weight and no override', () => {
    expect(computeBillableWeightKg({ containerTareTotalKg: '5900.5' })).toBeNull()
  })

  it('computes payload from gross minus tare and prefers an explicit payload', () => {
    expect(computeContainerPayloadKg({ grossWeightKg: '30480', tareWeightKg: '2200' })).toBe('28280.000')
    expect(computeContainerPayloadKg({
      grossWeightKg: '30480',
      tareWeightKg: '2200',
      payloadWeightKg: '28000',
    })).toBe('28000.000')
    expect(computeContainerPayloadKg({ grossWeightKg: '30480' })).toBeNull()
  })

  it('rounds to three decimals and rejects non-finite input', () => {
    expect(roundWeight(1.23456)).toBe(1.235)
    expect(weightToString(1.23456)).toBe('1.235')
    expect(weightToString(Number.NaN)).toBeNull()
  })
})

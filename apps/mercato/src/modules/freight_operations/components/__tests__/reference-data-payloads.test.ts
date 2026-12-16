/** @jest-environment node */
import { toCommissionRulePayload, type CommissionRuleFormValues } from '../referenceData/commissionRules'
import { toContainerTypePayload, type ContainerTypeFormValues } from '../referenceData/containerTypes'

describe('reference data payloads with numeric form values', () => {
  it('accepts numbers from CrudForm number fields for commission rules', () => {
    const values = {
      code: ' sar-1 ',
      name: ' Driver commission ',
      basis: 'per_movement',
      rateAmount: 125.5,
      minimumAmount: 10,
      maximumAmount: null,
      currencyCode: 'sar',
      priority: 50,
      legType: 'any',
      originText: '',
      destinationText: '  Dammam  ',
      isActive: true,
    } as unknown as CommissionRuleFormValues
    expect(toCommissionRulePayload(values)).toEqual({
      code: 'SAR-1',
      name: 'Driver commission',
      basis: 'per_movement',
      rateAmount: '125.5',
      minimumAmount: '10',
      maximumAmount: null,
      currencyCode: 'SAR',
      priority: 50,
      legType: null,
      originText: null,
      destinationText: 'Dammam',
      isActive: true,
    })
  })

  it('accepts numbers from CrudForm number fields for container types', () => {
    const values = {
      code: ' 40hc ',
      name: '40 ft high cube',
      isoCode: '',
      teu: 2,
      tareWeightKg: 3900,
      maxGrossWeightKg: undefined,
      isActive: true,
      sortOrder: 10,
    } as unknown as ContainerTypeFormValues
    expect(toContainerTypePayload(values)).toEqual({
      code: '40HC',
      name: '40 ft high cube',
      isoCode: null,
      teu: '2',
      tareWeightKg: '3900',
      maxGrossWeightKg: null,
      isActive: true,
      sortOrder: 10,
    })
  })
})

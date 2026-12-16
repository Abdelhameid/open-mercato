import { buildOrderPrefill, matchPrefillCustomer, matchPrefillPort } from '../extraction/prefill'

const ports = [
  { id: 'port-jed', code: 'SAJED', name: 'Jeddah Islamic Port', nameAr: 'ميناء جدة الإسلامي', countryCode: 'SA' },
  { id: 'port-sha', code: 'CNSHA', name: 'Shanghai', nameAr: 'شنغهاي', countryCode: 'CN' },
  { id: 'port-dmm', code: 'SADMM', name: 'King Abdulaziz Port', nameAr: 'ميناء الملك عبدالعزيز', countryCode: 'SA' },
]

const customers = [
  { id: 'cust-acme', displayName: 'Acme Import' },
  { id: 'cust-other', displayName: 'Other Trading Co' },
]

describe('freight order extraction prefill', () => {
  it('matches ports by code, English name, Arabic name and partial text', () => {
    expect(matchPrefillPort(ports, 'CNSHA')?.id).toBe('port-sha')
    expect(matchPrefillPort(ports, 'Shanghai Port')?.id).toBe('port-sha')
    expect(matchPrefillPort(ports, 'ميناء جدة الإسلامي')?.id).toBe('port-jed')
    expect(matchPrefillPort(ports, 'Jeddah')?.id).toBe('port-jed')
    expect(matchPrefillPort(ports, 'Unknown Port')).toBeNull()
  })

  it('matches a customer by normalized display name', () => {
    expect(matchPrefillCustomer(customers, '  acme   import ')?.id).toBe('cust-acme')
    expect(matchPrefillCustomer(customers, 'ACME IMPORT LLC')?.id).toBe('cust-acme')
    expect(matchPrefillCustomer(customers, 'Nobody')).toBeNull()
  })

  it('builds a form patch from normalized bill of lading facts', () => {
    const result = buildOrderPrefill({
      normalized: {
        blNumber: 'MSCU 123456',
        blIssueDate: '2026-12-01',
        importerName: 'Acme Import',
        shippingLine: 'MSC',
        vesselName: 'MSC Aurora',
        voyageNumber: 'V-42',
        countryOfOrigin: 'CN',
        portOfLoadingName: 'Shanghai',
        portOfDischargeName: 'Jeddah Islamic Port',
        shipmentWeightKg: '23900',
        cargoDescription: 'Solar panels',
        containers: [{ containerNumber: 'MSCU1234567' }],
        confidence: 0.9,
        warnings: ['Check the seal number.'],
      },
      ports,
      customers,
      current: {},
    })
    expect(result.values).toEqual({
      orderType: 'port_import',
      blNumber: 'MSCU 123456',
      blIssueDate: '2026-12-01',
      importerName: 'Acme Import',
      shippingLine: 'MSC',
      vesselName: 'MSC Aurora',
      voyageNumber: 'V-42',
      countryOfOrigin: 'CN',
      portOfLoadingId: 'port-sha',
      portOfDischargeId: 'port-jed',
      shipmentWeightKg: '23900',
      cargoDescription: 'Solar panels',
      pickupLocation: 'Jeddah Islamic Port',
      customerId: 'cust-acme',
    })
    expect(result.containersDetected).toBe(1)
    expect(result.warnings).toEqual(['Check the seal number.'])
    expect(result.matchedCustomerName).toBe('Acme Import')
    expect(result.unmatchedPortOfLoadingName).toBeNull()
    expect(result.unmatchedPortOfDischargeName).toBeNull()
  })

  it('keeps existing customer, pickup and cargo values and reports unmatched ports', () => {
    const result = buildOrderPrefill({
      normalized: {
        importerName: 'Acme Import',
        portOfLoadingName: 'Somewhere',
        portOfDischargeName: 'Nowhere',
        cargoDescription: 'Extracted cargo',
        countryOfOrigin: 'Atlantis',
      },
      ports,
      customers,
      current: {
        customerId: 'cust-other',
        pickupLocation: 'Riyadh warehouse',
        cargoDescription: 'Typed cargo',
      },
    })
    expect(result.values.customerId).toBeUndefined()
    expect(result.values.pickupLocation).toBeUndefined()
    expect(result.values.cargoDescription).toBeUndefined()
    expect(result.values.countryOfOrigin).toBeUndefined()
    expect(result.unmatchedPortOfLoadingName).toBe('Somewhere')
    expect(result.unmatchedPortOfDischargeName).toBe('Nowhere')
    expect(result.matchedCustomerName).toBe('Acme Import')
  })
})

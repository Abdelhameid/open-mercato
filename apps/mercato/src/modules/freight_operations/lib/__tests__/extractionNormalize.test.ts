import { normalizeExtractionData, normalizeAmount, normalizeCountryCode, normalizeDateText, normalizeWeightKg } from '../extraction/normalize'

describe('freight extraction normalization', () => {
  it('strips currency text and thousands separators from amounts', () => {
    expect(normalizeAmount('SR 1,250.50')).toBe('1250.50')
    expect(normalizeAmount('(40.00)')).toBe('-40.00')
    expect(normalizeAmount('1.234,50')).toBe('1.23450')
    expect(normalizeAmount(null)).toBeUndefined()
  })

  it('converts tons to kilograms and keeps kilogram values', () => {
    expect(normalizeWeightKg('23.9 tons')).toBe('23900')
    expect(normalizeWeightKg('18,000 kg')).toBe('18000')
  })

  it('normalizes printed dates to ISO', () => {
    expect(normalizeDateText('2026-12-01')).toBe('2026-12-01')
    expect(normalizeDateText('01/12/2026')).toBe('2026-12-01')
    expect(normalizeDateText('2026/12/01')).toBe('2026-12-01')
    expect(normalizeDateText('not a date')).toBeUndefined()
  })

  it('normalizes a bill of lading including container numbers and weights', () => {
    const normalized = normalizeExtractionData('bill_of_lading', {
      blNumber: ' MSCU 123456 ',
      issueDate: '01/12/2026',
      importerName: 'Acme Import',
      shippingLine: 'MSC',
      vesselName: 'MSC Aurora',
      voyageNumber: 'V-42',
      countryOfOrigin: 'cn',
      portOfLoadingName: 'Shanghai',
      portOfDischargeName: 'Jeddah Islamic Port',
      shipmentWeightKg: '23.9 tons',
      cargoDescription: 'Solar panels',
      containers: [{
        containerNumber: 'mscu 1234567',
        sealNumber: 'seal-9',
        containerTypeCode: '40hc',
        tareWeightKg: '3.7 t',
        grossWeightKg: '27.6 t',
      }],
      confidence: 0.92,
      warnings: [],
    }) as Record<string, unknown>
    expect(normalized).toMatchObject({
      blNumber: 'MSCU 123456',
      blIssueDate: '2026-12-01',
      countryOfOrigin: 'CN',
      shipmentWeightKg: '23900',
      confidence: 0.92,
    })
    expect(normalized.containers).toEqual([{
      containerNumber: 'MSCU1234567',
      sealNumber: 'SEAL-9',
      containerTypeCode: '40HC',
      tareWeightKg: '3700',
      grossWeightKg: '27600',
    }])
  })

  it('resolves country names to ISO codes', () => {
    expect(normalizeCountryCode('China')).toBe('CN')
    expect(normalizeCountryCode('china')).toBe('CN')
    expect(normalizeCountryCode('United Arab Emirates')).toBe('AE')
    expect(normalizeCountryCode('cn')).toBe('CN')
    expect(normalizeCountryCode('Atlantis')).toBeUndefined()
  })

  it('accepts a full country name in the bill of lading payload', () => {
    const normalized = normalizeExtractionData('bill_of_lading', {
      blNumber: 'BL-1',
      issueDate: null,
      importerName: null,
      shippingLine: null,
      vesselName: null,
      voyageNumber: null,
      countryOfOrigin: 'China',
      portOfLoadingName: null,
      portOfDischargeName: null,
      shipmentWeightKg: null,
      cargoDescription: null,
      containers: [],
      confidence: 0.7,
      warnings: [],
    }) as Record<string, unknown>
    expect(normalized.countryOfOrigin).toBe('CN')
  })

  it('normalizes invoice totals, currency and line kinds', () => {
    const normalized = normalizeExtractionData('yard_invoice', {
      invoiceNumber: 'YARD-1',
      invoiceDate: '2026-12-05',
      vendorName: 'Jeddah Yard',
      currencyCode: 'sar',
      netAmount: '1,000',
      vatAmount: '150',
      grossAmount: '1,150',
      slotNumber: 'SLOT-4',
      bookingReference: 'BK-9',
      reservedFrom: '2026-12-05',
      reservedTo: '2026-12-06',
      lines: [{
        description: 'Storage',
        serviceDate: '05/12/2026',
        kind: 'yard_storage',
        quantity: '2',
        unitAmountNet: '500',
        netAmount: '1,000',
        vatRate: '15',
        vatAmount: '150',
        reference: 'SLOT-4',
      }],
      confidence: 0.8,
      warnings: ['Check the storage days.'],
    }) as Record<string, unknown>
    expect(normalized).toMatchObject({
      invoiceNumber: 'YARD-1',
      currencyCode: 'SAR',
      netAmount: '1000',
      slotNumber: 'SLOT-4',
      reservedFrom: '2026-12-05',
      confidence: 0.8,
      warnings: ['Check the storage days.'],
    })
    expect(normalized.lines).toEqual([{
      description: 'Storage',
      serviceDate: '2026-12-05',
      kind: 'yard_storage',
      quantity: '2',
      unitAmountNet: '500',
      netAmount: '1000',
      vatRate: '15',
      vatAmount: '150',
      reference: 'SLOT-4',
    }])
  })
})

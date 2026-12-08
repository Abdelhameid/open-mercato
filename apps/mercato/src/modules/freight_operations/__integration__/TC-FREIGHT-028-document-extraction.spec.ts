import { expect, test } from '@playwright/test'
import { getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  applyFreightExtractionFixture,
  createFreightOrderFixture,
  deleteFreightEntityIfExists,
  discardFreightExtractionFixture,
  extractFreightDocumentFixture,
  getFreightExpenses,
  getFreightExtractions,
  getFreightOrderContainers,
  getFreightOrderFixture,
  uniqueFreightSuffix,
  uploadFreightDocumentFixture,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations'],
}

const COMPANIES = '/api/customers/companies'
const ORDERS = '/api/freight_operations/orders'

function billOfLadingFacts(suffix: string): Record<string, unknown> {
  return {
    blNumber: `BL-AI-${suffix}`,
    issueDate: '2026-12-01',
    importerName: 'Extraction Importer',
    shippingLine: 'QA Line',
    vesselName: 'QA Vessel',
    voyageNumber: 'V-777',
    countryOfOrigin: 'CN',
    portOfLoadingName: 'Shanghai',
    portOfDischargeName: 'Jeddah Islamic Port',
    shipmentWeightKg: '23.9 tons',
    cargoDescription: `Extracted cargo ${suffix}`,
    containers: [{
      containerNumber: 'MSCU1234567',
      sealNumber: 'SEAL-777',
      containerTypeCode: '40HC',
      tareWeightKg: '3.7 t',
      grossWeightKg: '27.6 t',
    }],
    confidence: 0.9,
    warnings: [],
  }
}

function yardInvoiceFacts(suffix: string): Record<string, unknown> {
  return {
    invoiceNumber: `YARD-${suffix}`,
    invoiceDate: '2026-12-05',
    vendorName: 'QA Yard Co',
    currencyCode: 'SAR',
    netAmount: '1000',
    vatAmount: '150',
    grossAmount: '1150',
    slotNumber: 'SLOT-7',
    bookingReference: 'BK-7',
    reservedFrom: '2026-12-05',
    reservedTo: '2026-12-06',
    lines: [
      {
        description: 'Yard storage',
        serviceDate: '2026-12-05',
        kind: 'yard_storage',
        quantity: '2',
        unitAmountNet: '400',
        netAmount: '800',
        vatRate: '15',
        vatAmount: '120',
        reference: 'SLOT-7',
      },
      {
        description: 'Appointment slot',
        serviceDate: '2026-12-05',
        kind: 'appointment_slot',
        quantity: '1',
        unitAmountNet: '200',
        netAmount: '200',
        vatRate: '15',
        vatAmount: '30',
        reference: 'SLOT-7',
      },
    ],
    confidence: 0.85,
    warnings: [],
  }
}

/**
 * TC-FREIGHT-028: a simulated B/L and yard invoice are uploaded, the manual
 * extraction path records an audited fact set (the AI path is optional in this
 * environment), applying fills empty order fields, merges containers and
 * creates billable expenses, and the audit row/link plus re-apply/discard
 * guards behave predictably.
 */
test.describe('TC-FREIGHT-028: document extraction', () => {
  test('uploads, records, applies and audits a bill of lading', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Extraction TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Extraction TC ${suffix}` }
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-EXTRACT-${suffix}`,
        cargoDescription: `Original cargo ${suffix}`,
        agreedAmountNet: '2000',
      })
      orderId = order.id

      const uploaded = await uploadFreightDocumentFixture(request, token, order.id, {
        documentKind: 'bill_of_lading',
        reference: `BL-REF-${suffix}`,
      })
      const pending = await getFreightExtractions(request, token, order.id)
      expect(pending.items).toHaveLength(1)
      expect(pending.items[0]).toMatchObject({
        id: uploaded.extractionId,
        documentKind: 'bill_of_lading',
        status: 'pending',
        attachmentId: uploaded.attachmentId,
      })
      expect(pending.items[0]?.fileName).toBe(uploaded.fileName)
      expect(pending.links).toHaveLength(1)
      expect(pending.links[0]).toMatchObject({
        extractionId: uploaded.extractionId,
        attachmentId: uploaded.attachmentId,
        reference: `BL-REF-${suffix}`,
      })

      const extracted = await extractFreightDocumentFixture(request, token, uploaded.extractionId, billOfLadingFacts(suffix))
      expect(extracted.ok, JSON.stringify(extracted.body)).toBeTruthy()
      expect(extracted.body).toMatchObject({ status: 'ok', source: 'manual' })
      const normalized = extracted.body?.normalizedData as Record<string, unknown>
      expect(normalized.blNumber).toBe(`BL-AI-${suffix}`)
      expect(normalized.shipmentWeightKg).toBe('23900')

      const apply = await applyFreightExtractionFixture(
        request,
        token,
        uploaded.extractionId,
        billOfLadingFacts(suffix),
        { overwriteFields: ['blNumber'] },
      )
      expect(apply.ok, JSON.stringify(apply.body)).toBeTruthy()
      const applied = apply.body?.applied as Record<string, unknown>
      expect(Number(applied.containersAdded)).toBe(1)
      expect(applied.fields).toEqual(expect.arrayContaining(['blNumber', 'blIssueDate', 'importerName', 'countryOfOrigin', 'shipmentWeightKg']))

      const stored = await getFreightOrderFixture(request, token, order.id)
      expect(stored?.bl_number).toBe(`BL-AI-${suffix}`)
      expect(stored?.importer_name).toBe('Extraction Importer')
      expect(stored?.country_of_origin).toBe('CN')
      expect(stored?.shipment_weight_kg).toBe('23900.000')
      expect(stored?.cargo_description).toBe(`Original cargo ${suffix}`)

      const containers = await getFreightOrderContainers(request, token, order.id)
      expect(containers).toHaveLength(1)
      expect(containers[0]).toMatchObject({
        containerNumber: 'MSCU1234567',
        sealNumber: 'SEAL-777',
        source: 'extracted',
      })

      const appliedRows = await getFreightExtractions(request, token, order.id)
      expect(appliedRows.items[0]).toMatchObject({ status: 'applied', source: 'manual' })
      const appliedSummary = appliedRows.items[0]?.appliedData as Record<string, unknown>
      expect(appliedSummary.containersAdded).toBe(1)

      const reapply = await applyFreightExtractionFixture(request, token, uploaded.extractionId)
      expect(reapply.status).toBe(409)

      const missing = await applyFreightExtractionFixture(request, token, '00000000-0000-4000-8000-000000000001')
      expect(missing.status).toBe(404)
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })

  test('creates billable expenses from a yard invoice and discards another document', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Extraction invoice TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Extraction invoice TC ${suffix}` }
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-INV-${suffix}`,
        cargoDescription: `Invoice cargo ${suffix}`,
        agreedAmountNet: '1500',
      })
      orderId = order.id

      const uploaded = await uploadFreightDocumentFixture(request, token, order.id, { documentKind: 'yard_invoice' })
      const extracted = await extractFreightDocumentFixture(request, token, uploaded.extractionId, yardInvoiceFacts(suffix))
      expect(extracted.ok, JSON.stringify(extracted.body)).toBeTruthy()

      const apply = await applyFreightExtractionFixture(request, token, uploaded.extractionId)
      expect(apply.ok, JSON.stringify(apply.body)).toBeTruthy()
      const applied = apply.body?.applied as Record<string, unknown>
      expect(Number(applied.expensesCreated)).toBe(2)

      const expenses = await getFreightExpenses(request, token, order.id)
      expect(expenses).toHaveLength(2)
      const storage = expenses.find((expense) => expense.kind === 'yard_storage')
      const appointment = expenses.find((expense) => expense.kind === 'appointment_slot')
      expect(storage).toMatchObject({
        invoiceNumber: `YARD-${suffix}`,
        extractionId: uploaded.extractionId,
        isBillable: true,
        netAmount: '800.0000',
        vatAmount: '120.0000',
      })
      expect(appointment).toMatchObject({
        invoiceNumber: `YARD-${suffix}`,
        isBillable: true,
        netAmount: '200.0000',
      })

      const appliedAgain = await applyFreightExtractionFixture(request, token, uploaded.extractionId)
      expect(appliedAgain.status).toBe(409)

      const carrierDoc = await uploadFreightDocumentFixture(request, token, order.id, { documentKind: 'carrier_invoice' })
      const discarded = await discardFreightExtractionFixture(request, token, carrierDoc.extractionId)
      expect(discarded.ok, JSON.stringify(discarded.body)).toBeTruthy()
      const rows = await getFreightExtractions(request, token, order.id)
      const carrierRow = rows.items.find((item) => item.id === carrierDoc.extractionId)
      expect(carrierRow?.status).toBe('discarded')
      const applyDiscarded = await applyFreightExtractionFixture(request, token, carrierDoc.extractionId)
      expect(applyDiscarded.status).toBe(409)
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

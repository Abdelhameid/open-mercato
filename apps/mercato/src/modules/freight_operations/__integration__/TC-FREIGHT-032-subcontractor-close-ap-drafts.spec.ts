import { expect, test } from '@playwright/test'
import { getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  assignFreightMovementFixture,
  closeFreightOrderFixture,
  createApVendorFixture,
  createFreightCarrierFixture,
  createFreightMovementFixture,
  createFreightOrderFixture,
  deleteFreightEntityIfExists,
  getFreightApInvoices,
  getFreightJobSummary,
  getFreightMovements,
  isoInstant,
  runFreightMovementAction,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations', 'financial'],
}

const COMPANIES = '/api/customers/companies'
const ORDERS = '/api/freight_operations/orders'
const VENDORS = '/api/financial/ap/vendors'

test.describe('TC-FREIGHT-032: subcontractor close creates one carrier AP draft', () => {
  test('closes a subcontracted leg with a deterministic AP bill and no driver commission', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Subcontract close TC ${suffix}`)
    const cleanup: Array<{ path: string; id: string | null }> = []
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: { id: company, kind: 'company' as const, displayName: `Subcontract close TC ${suffix}` },
        orderType: 'port_import',
        blNumber: `BL-SUB-${suffix}`,
        cargoDescription: `Subcontract cargo ${suffix}`,
        pickupLocation: 'Jeddah Islamic Port',
        dropoffLocation: 'Riyadh warehouse',
        agreedAmountNet: '1500',
      })
      orderId = order.id
      const vendorId = await createApVendorFixture(request, token)
      cleanup.push({ path: VENDORS, id: vendorId })
      const carrierCode = `C${Date.now().toString(36).toUpperCase()}`.slice(0, 20)
      const carrierId = await createFreightCarrierFixture(request, token, {
        code: carrierCode,
        name: `Subcontract carrier ${suffix}`,
        apVendorId: vendorId,
      })
      const movementId = await createFreightMovementFixture(request, token, order.id, {
        legType: 'port_to_destination',
        origin: 'Jeddah Islamic Port',
        destination: 'Riyadh warehouse',
        plannedStartAt: isoInstant(1),
        plannedEndAt: isoInstant(1.4),
        distanceKm: '950',
        subcontractCostNet: '800',
      })
      await assignFreightMovementFixture(request, token, movementId, {
        assignmentMode: 'subcontracted',
        carrierId,
        carrierDriverName: `Carrier driver ${suffix}`,
        carrierVehiclePlate: `SUB-${suffix.slice(-6)}`,
      })
      const setVat = await runFreightMovementAction(request, token, movementId, 'dispatch')
      expect(setVat.ok, JSON.stringify(setVat.body)).toBeTruthy()
      for (const step of ['deliver', 'complete'] as const) {
        const result = await runFreightMovementAction(request, token, movementId, step, {
          ...(step === 'deliver' ? { podReference: `POD-SUB-${suffix}` } : {}),
        })
        expect(result.ok, `${step}: ${JSON.stringify(result.body)}`).toBeTruthy()
      }

      const close = await closeFreightOrderFixture(request, token, order.id)
      expect(close.ok, JSON.stringify(close.body)).toBeTruthy()
      const body = close.body as Record<string, unknown>
      expect(body.hrIncentiveIds).toEqual([])
      expect((body.apInvoiceIds as string[]).length).toBe(1)

      const bills = await getFreightApInvoices(request, token, `FREIGHT-${String((await getFreightJobSummary(request, token, order.id))?.orderNumber ?? '')}-C-`)
      const orderRow = await getFreightJobSummary(request, token, order.id)
      expect(orderRow?.apCostNet).toBe('800.00')
      expect(orderRow?.commissionNet).toBe('0.00')
      expect(bills.some((bill) => bill.id === (body.apInvoiceIds as string[])[0])).toBeTruthy()

      const movements = await getFreightMovements(request, token, order.id)
      expect(movements[0]?.carrierApInvoiceId).toBe((body.apInvoiceIds as string[])[0])
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

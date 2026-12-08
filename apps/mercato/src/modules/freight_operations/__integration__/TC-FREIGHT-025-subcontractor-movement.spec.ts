import { expect, test } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  assignFreightMovementFixture,
  createApVendorFixture,
  createFreightCarrierFixture,
  createFreightMovementFixture,
  createFreightOrderFixture,
  deleteFreightEntityIfExists,
  getFreightMovements,
  getFreightOrderFixture,
  isoInstant,
  runFreightMovementAction,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'financial', 'customers', 'sales'],
}

const COMPANIES = '/api/customers/companies'
const CARRIERS = '/api/freight_operations/carriers'
const VENDORS = '/api/financial/ap/vendors'
const ORDERS = '/api/freight_operations/orders'

/**
 * TC-FREIGHT-025: a leg can be subcontracted to a carrier linked to an AP
 * vendor. The movement keeps the carrier snapshot, never an HR driver, and is
 * excluded from driver commissions. A carrier without an AP vendor is refused.
 */
test.describe('TC-FREIGHT-025: subcontractor movement', () => {
  test('subcontracts a leg to a carrier and refuses one without an AP vendor', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Subcontract TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Subcontract TC ${suffix}` }
    const cleanup: Array<{ path: string; id: string | null }> = []
    let orderId: string | null = null

    try {
      const vendorId = await createApVendorFixture(request, token)
      cleanup.push({ path: VENDORS, id: vendorId })
      const carrierId = await createFreightCarrierFixture(request, token, { apVendorId: vendorId })
      cleanup.push({ path: CARRIERS, id: carrierId })
      const carrierWithoutVendor = await createFreightCarrierFixture(request, token)
      cleanup.push({ path: CARRIERS, id: carrierWithoutVendor })

      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-SUB-${suffix}`,
        shipmentWeightKg: '9000',
        cargoDescription: `Subcontract cargo ${suffix}`,
        pickupLocation: 'Jeddah Port',
        dropoffLocation: 'Dammam yard',
        agreedAmountNet: '1800',
      })
      orderId = order.id

      const movement = await createFreightMovementFixture(request, token, order.id, {
        plannedStartAt: isoInstant(1),
        plannedEndAt: isoInstant(1.5),
        subcontractCostNet: '900',
      })
      await assignFreightMovementFixture(request, token, movement, {
        assignmentMode: 'subcontracted',
        carrierId,
        carrierDriverName: 'Carrier driver',
        carrierVehiclePlate: 'CAR-1234',
      })

      let rows = await getFreightMovements(request, token, order.id)
      expect(rows[0]?.assignmentMode).toBe('subcontracted')
      expect(rows[0]?.carrierId).toBe(carrierId)
      expect(rows[0]?.vehicleId).toBeNull()
      expect(rows[0]?.driverId).toBeNull()
      expect(rows[0]?.commissionExcluded).toBe(true)
      expect((rows[0]?.carrierSnapshot as Record<string, unknown> | null)?.apVendorId).toBe(vendorId)
      expect((await getFreightOrderFixture(request, token, order.id))?.status).toBe('assigned')

      const dispatch = await runFreightMovementAction(request, token, movement, 'dispatch')
      expect(dispatch.ok, JSON.stringify(dispatch.body)).toBeTruthy()
      const deliver = await runFreightMovementAction(request, token, movement, 'deliver', {
        podReference: `POD-SUB-${suffix}`,
      })
      expect(deliver.ok, JSON.stringify(deliver.body)).toBeTruthy()
      const complete = await runFreightMovementAction(request, token, movement, 'complete')
      expect(complete.ok, JSON.stringify(complete.body)).toBeTruthy()
      expect((await getFreightOrderFixture(request, token, order.id))?.status).toBe('completed')

      const invalidMovement = await createFreightMovementFixture(request, token, order.id, {
        legType: 'yard_to_warehouse',
        origin: 'Dammam yard',
        destination: 'Dammam warehouse',
        plannedStartAt: isoInstant(2),
        plannedEndAt: isoInstant(2.5),
      })
      const invalidAssign = await apiRequest(request, 'POST', '/api/freight_operations/orders/movements/assign', {
        token,
        data: {
          id: invalidMovement,
          assignmentMode: 'subcontracted',
          carrierId: carrierWithoutVendor,
        },
        retryTransport: false,
      })
      expect(invalidAssign.status()).toBe(409)
      rows = await getFreightMovements(request, token, order.id)
      const second = rows.find((row) => row.id === invalidMovement)
      expect(second?.status).toBe('planned')
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

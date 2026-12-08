import { expect, test, type APIRequestContext } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  assignFreightMovementFixture,
  createFreightMovementFixture,
  createFreightOrderFixture,
  createTransportDriverFixture,
  createTransportVehicleFixture,
  deleteFreightEntityIfExists,
  getFreightMovements,
  getFreightOrderFixture,
  isoInstant,
  runFreightMovementAction,
  runFreightOrderAction,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations'],
}

const COMPANIES = '/api/customers/companies'
const VEHICLES = '/api/transport_operations/vehicles'
const DRIVERS = '/api/transport_operations/drivers'
const ORDERS = '/api/freight_operations/orders'

type JsonMap = Record<string, unknown>

/**
 * TC-FREIGHT-024: a port order executes as several movements, each with its
 * own resource, and the order's headline status rolls up from the movement
 * states until every leg is completed.
 */
test.describe('TC-FREIGHT-024: multi-leg port order lifecycle', () => {
  test('runs two own-fleet legs and rolls the order to completed', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Multi-leg TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Multi-leg TC ${suffix}` }
    const cleanup: Array<{ path: string; id: string | null }> = []
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-LEG-${suffix}`,
        shipmentWeightKg: '18000',
        cargoDescription: `Multi-leg cargo ${suffix}`,
        pickupLocation: 'Jeddah Port',
        dropoffLocation: 'Riyadh warehouse',
        agreedAmountNet: '3000',
      })
      orderId = order.id

      const vehicle1 = await createTransportVehicleFixture(request, token)
      const driver1 = await createTransportDriverFixture(request, token)
      const vehicle2 = await createTransportVehicleFixture(request, token)
      const driver2 = await createTransportDriverFixture(request, token)
      cleanup.push(
        { path: VEHICLES, id: vehicle1 },
        { path: DRIVERS, id: driver1 },
        { path: VEHICLES, id: vehicle2 },
        { path: DRIVERS, id: driver2 },
      )

      const firstLeg = await createFreightMovementFixture(request, token, order.id, {
        legType: 'port_to_yard',
        origin: 'Jeddah Port',
        destination: 'Holding yard',
        plannedStartAt: isoInstant(1),
        plannedEndAt: isoInstant(1.3),
      })
      const secondLeg = await createFreightMovementFixture(request, token, order.id, {
        legType: 'yard_to_warehouse',
        origin: 'Holding yard',
        destination: 'Riyadh warehouse',
        plannedStartAt: isoInstant(2),
        plannedEndAt: isoInstant(2.3),
      })

      await assignFreightMovementFixture(request, token, firstLeg, {
        assignmentMode: 'own_fleet',
        vehicleId: vehicle1,
        driverId: driver1,
      })
      await assignFreightMovementFixture(request, token, secondLeg, {
        assignmentMode: 'own_fleet',
        vehicleId: vehicle2,
        driverId: driver2,
      })
      expect((await getFreightOrderFixture(request, token, order.id))?.status).toBe('assigned')

      const dispatchFirst = await runFreightMovementAction(request, token, firstLeg, 'dispatch')
      expect(dispatchFirst.ok, JSON.stringify(dispatchFirst.body)).toBeTruthy()
      expect((await getFreightOrderFixture(request, token, order.id))?.status).toBe('in_transit')

      const deliverFirst = await runFreightMovementAction(request, token, firstLeg, 'deliver', {
        podReference: `POD-LEG1-${suffix}`,
      })
      expect(deliverFirst.ok, JSON.stringify(deliverFirst.body)).toBeTruthy()
      const completeFirst = await runFreightMovementAction(request, token, firstLeg, 'complete')
      expect(completeFirst.ok, JSON.stringify(completeFirst.body)).toBeTruthy()
      expect((await getFreightOrderFixture(request, token, order.id))?.status).toBe('assigned')

      const dispatchSecond = await runFreightMovementAction(request, token, secondLeg, 'dispatch')
      expect(dispatchSecond.ok, JSON.stringify(dispatchSecond.body)).toBeTruthy()
      const deliverSecond = await runFreightMovementAction(request, token, secondLeg, 'deliver', {
        podReference: `POD-LEG2-${suffix}`,
      })
      expect(deliverSecond.ok, JSON.stringify(deliverSecond.body)).toBeTruthy()
      const completeSecond = await runFreightMovementAction(request, token, secondLeg, 'complete')
      expect(completeSecond.ok, JSON.stringify(completeSecond.body)).toBeTruthy()

      const completed = await getFreightOrderFixture(request, token, order.id)
      expect(completed?.status).toBe('completed')
      expect(completed?.completed_at).toBeTruthy()

      const movements = await getFreightMovements(request, token, order.id)
      expect(movements).toHaveLength(2)
      expect(movements.map((movement) => movement.sequence)).toEqual([1, 2])
      expect(movements.map((movement) => movement.status)).toEqual(['completed', 'completed'])
      expect(movements.map((movement) => movement.assignmentMode)).toEqual(['own_fleet', 'own_fleet'])

      const legacyInvoice = await runFreightOrderAction(request, token, order.id, 'invoice')
      expect(legacyInvoice.status).toBe(409)
      expect(String((legacyInvoice.body as JsonMap | null)?.error ?? '')).toContain('closing')
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

import { expect, test } from '@playwright/test'
import { getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  assignFreightMovementFixture,
  createApVendorFixture,
  createFreightCarrierFixture,
  createFreightCommissionRuleFixture,
  createFreightMovementFixture,
  createFreightOrderFixture,
  createTransportDriverFixture,
  createTransportVehicleFixture,
  deleteFreightEntityIfExists,
  getFreightCommissions,
  isoInstant,
  recomputeFreightCommissions,
  runFreightMovementAction,
  uniqueFreightSuffix,
  voidFreightCommission,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations', 'financial'],
}

const COMPANIES = '/api/customers/companies'
const VEHICLES = '/api/transport_operations/vehicles'
const DRIVERS = '/api/transport_operations/drivers'
const ORDERS = '/api/freight_operations/orders'
const RULES = '/api/freight_operations/commission-rules'
const VENDORS = '/api/financial/ap/vendors'

type JsonMap = Record<string, unknown>

function activeAccruals(items: JsonMap[]): JsonMap[] {
  return items.filter((item) => !item.voidedAt)
}

/**
 * TC-FREIGHT-027: completing an own-fleet movement on a port order accrues the
 * matching route commission with a rule snapshot; a subcontracted movement is
 * audited as skipped, recompute voids and re-accrues, and a manual void is
 * final.
 */
test.describe('TC-FREIGHT-027: driver commission accrual', () => {
  test('accrues own-fleet, skips subcontracted, recomputes and voids', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Commission TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Commission TC ${suffix}` }
    const cleanup: Array<{ path: string; id: string | null }> = []
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-COM-${suffix}`,
        cargoDescription: `Commission cargo ${suffix}`,
        pickupLocation: 'Jeddah Islamic Port',
        dropoffLocation: 'Holding yard',
        agreedAmountNet: '3000',
        shipmentWeightKg: '18000',
      })
      orderId = order.id

      const ruleId = await createFreightCommissionRuleFixture(request, token, {
        code: `TC027${suffix}`.slice(0, 40),
        name: `Port to yard ${suffix}`,
        basis: 'per_movement',
        rateAmount: '50',
        legType: 'port_to_yard',
        customerId: company,
        originText: 'Jeddah Islamic Port',
        destinationText: 'Holding yard',
        priority: 1,
      })
      cleanup.push({ path: RULES, id: ruleId })

      const vehicleId = await createTransportVehicleFixture(request, token)
      const driverId = await createTransportDriverFixture(request, token)
      cleanup.push({ path: VEHICLES, id: vehicleId }, { path: DRIVERS, id: driverId })

      const ownFleetLeg = await createFreightMovementFixture(request, token, order.id, {
        legType: 'port_to_yard',
        origin: 'Jeddah Islamic Port',
        destination: 'Holding yard',
        plannedStartAt: isoInstant(1),
        plannedEndAt: isoInstant(1.2),
      })
      const carrierVendorId = await createApVendorFixture(request, token)
      const carrierId = await createFreightCarrierFixture(request, token, {
        apVendorId: carrierVendorId,
        name: `Commission carrier ${suffix}`,
      })
      cleanup.push({ path: VENDORS, id: carrierVendorId })
      const subcontractedLeg = await createFreightMovementFixture(request, token, order.id, {
        legType: 'yard_to_warehouse',
        origin: 'Holding yard',
        destination: 'Riyadh warehouse',
        plannedStartAt: isoInstant(2),
        plannedEndAt: isoInstant(2.2),
        subcontractCostNet: '800',
      })

      await assignFreightMovementFixture(request, token, ownFleetLeg, {
        assignmentMode: 'own_fleet',
        vehicleId,
        driverId,
      })
      await assignFreightMovementFixture(request, token, subcontractedLeg, {
        assignmentMode: 'subcontracted',
        carrierId,
        carrierDriverName: `Carrier driver ${suffix}`,
        carrierVehiclePlate: `CAR-${suffix.slice(-6)}`,
      })

      for (const step of ['dispatch', 'deliver', 'complete'] as const) {
        const result = await runFreightMovementAction(request, token, ownFleetLeg, step, {
          ...(step === 'deliver' ? { podReference: `POD-COM1-${suffix}` } : {}),
        })
        expect(result.ok, `own-fleet ${step}: ${JSON.stringify(result.body)}`).toBeTruthy()
      }

      const afterOwnFleet = await getFreightCommissions(request, token, order.id)
      expect(afterOwnFleet).toHaveLength(1)
      expect(afterOwnFleet[0]).toMatchObject({
        orderId: order.id,
        movementId: ownFleetLeg,
        ruleId,
        basis: 'per_movement',
        basisQuantity: '1.0000',
        rateAmount: '50.0000',
        computedAmountNet: '50.0000',
        currencyCode: 'SAR',
        status: 'accrued',
        hrSyncStatus: 'pending',
        skipReason: null,
      })
      expect(afterOwnFleet[0]?.employeeId).toBeTruthy()
      const ruleSnapshot = afterOwnFleet[0]?.ruleSnapshot as JsonMap | null
      expect(ruleSnapshot?.code).toBe(`TC027${suffix}`.slice(0, 40))
      expect(ruleSnapshot?.rateAmount).toBe('50.0000')

      for (const step of ['dispatch', 'deliver', 'complete'] as const) {
        const result = await runFreightMovementAction(request, token, subcontractedLeg, step, {
          ...(step === 'deliver' ? { podReference: `POD-COM2-${suffix}` } : {}),
        })
        expect(result.ok, `subcontracted ${step}: ${JSON.stringify(result.body)}`).toBeTruthy()
      }

      const afterBoth = await getFreightCommissions(request, token, order.id)
      const skipped = afterBoth.find((item) => item.movementId === subcontractedLeg)
      expect(skipped).toMatchObject({
        status: 'skipped',
        skipReason: 'subcontracted',
        computedAmountNet: '0.0000',
        employeeId: null,
      })

      const recompute = await recomputeFreightCommissions(request, token, order.id)
      expect(recompute.ok, JSON.stringify(recompute.body)).toBeTruthy()
      expect(recompute.body).toMatchObject({ voided: 2, accrued: 2 })

      const recomputed = activeAccruals(await getFreightCommissions(request, token, order.id))
      expect(recomputed).toHaveLength(2)
      const liveOwnFleet = recomputed.find((item) => item.movementId === ownFleetLeg)
      const liveSubcontracted = recomputed.find((item) => item.movementId === subcontractedLeg)
      expect(liveOwnFleet).toMatchObject({ status: 'accrued', computedAmountNet: '50.0000' })
      expect(liveSubcontracted).toMatchObject({ status: 'skipped', skipReason: 'subcontracted' })

      const voided = await voidFreightCommission(request, token, String(liveOwnFleet?.id), 'manual adjustment')
      expect(voided.ok, JSON.stringify(voided.body)).toBeTruthy()
      const afterVoid = activeAccruals(await getFreightCommissions(request, token, order.id))
      expect(afterVoid).toHaveLength(1)
      expect(afterVoid[0]?.movementId).toBe(subcontractedLeg)

      const doubleVoid = await voidFreightCommission(request, token, String(liveOwnFleet?.id))
      expect(doubleVoid.status).toBe(409)

      const reopen = await runFreightMovementAction(request, token, ownFleetLeg, 'reopen')
      expect(reopen.ok, JSON.stringify(reopen.body)).toBeTruthy()
      const afterReopen = activeAccruals(await getFreightCommissions(request, token, order.id))
      expect(afterReopen.some((item) => item.movementId === ownFleetLeg)).toBeFalsy()
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

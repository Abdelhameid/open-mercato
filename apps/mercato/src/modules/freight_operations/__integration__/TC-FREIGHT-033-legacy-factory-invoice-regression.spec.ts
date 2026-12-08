import { expect, test } from '@playwright/test'
import { getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  advanceFreightOrderToCompleted,
  assignFreightMovementFixture,
  createFreightMovementFixture,
  createFreightOrderFixture,
  createTransportDriverFixture,
  createTransportVehicleFixture,
  deleteFreightEntityIfExists,
  isoInstant,
  runFreightMovementAction,
  runFreightOrderAction,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations'],
}

const COMPANIES = '/api/customers/companies'
const ORDERS = '/api/freight_operations/orders'
const VEHICLES = '/api/transport_operations/vehicles'
const DRIVERS = '/api/transport_operations/drivers'

test.describe('TC-FREIGHT-033: legacy factory invoice regression', () => {
  test('land orders still invoice through the legacy action while port orders are redirected to close', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Legacy invoice TC ${suffix}`)
    const cleanup: Array<{ path: string; id: string | null }> = []
    let landOrderId: string | null = null
    let portOrderId: string | null = null

    try {
      const vehicleId = await createTransportVehicleFixture(request, token)
      const driverId = await createTransportDriverFixture(request, token)
      cleanup.push({ path: VEHICLES, id: vehicleId }, { path: DRIVERS, id: driverId })

      const land = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: { id: company, kind: 'company' as const, displayName: `Legacy invoice TC ${suffix}` },
        cargoDescription: `Legacy cargo ${suffix}`,
        agreedAmountNet: '900',
      })
      landOrderId = land.id
      await advanceFreightOrderToCompleted(request, token, land.id, vehicleId, driverId)
      const invoice = await runFreightOrderAction(request, token, land.id, 'invoice')
      expect(invoice.ok, JSON.stringify(invoice.body)).toBeTruthy()
      expect(invoice.body?.salesInvoiceId).toBeTruthy()

      const port = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: { id: company, kind: 'company' as const, displayName: `Legacy invoice TC ${suffix}` },
        orderType: 'port_import',
        blNumber: `BL-LEGACY-${suffix}`,
        cargoDescription: `Port legacy cargo ${suffix}`,
        pickupLocation: 'Jeddah Islamic Port',
        dropoffLocation: 'Holding yard',
        agreedAmountNet: '900',
      })
      portOrderId = port.id
      const movementId = await createFreightMovementFixture(request, token, port.id, {
        legType: 'port_to_yard',
        origin: 'Jeddah Islamic Port',
        destination: 'Holding yard',
        plannedStartAt: isoInstant(1),
        plannedEndAt: isoInstant(1.2),
      })
      await assignFreightMovementFixture(request, token, movementId, {
        assignmentMode: 'own_fleet',
        vehicleId,
        driverId,
      })
      for (const step of ['dispatch', 'deliver', 'complete'] as const) {
        const result = await runFreightMovementAction(request, token, movementId, step, {
          ...(step === 'deliver' ? { podReference: `POD-LEGACY-${suffix}` } : {}),
        })
        expect(result.ok, `${step}: ${JSON.stringify(result.body)}`).toBeTruthy()
      }
      const portInvoice = await runFreightOrderAction(request, token, port.id, 'invoice')
      expect(portInvoice.status).toBe(409)
      expect(String((portInvoice.body as Record<string, unknown> | null)?.error ?? '')).toContain('closing')
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, portOrderId)
      await deleteFreightEntityIfExists(request, token, ORDERS, landOrderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

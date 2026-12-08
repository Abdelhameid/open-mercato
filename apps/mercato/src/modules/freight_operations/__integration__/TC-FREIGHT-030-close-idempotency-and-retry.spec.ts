import { expect, test } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  assignFreightMovementFixture,
  closeFreightOrderFixture,
  createApVendorFixture,
  createFreightExpenseFixture,
  createFreightMovementFixture,
  createFreightOrderFixture,
  createTransportDriverFixture,
  createTransportVehicleFixture,
  deleteFreightEntityIfExists,
  getFreightApInvoices,
  getFreightOrderFixture,
  isoInstant,
  runFreightExpenseAction,
  runFreightMovementAction,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations', 'financial'],
}

const COMPANIES = '/api/customers/companies'
const ORDERS = '/api/freight_operations/orders'
const VENDORS = '/api/financial/ap/vendors'
const EXPENSES = '/api/freight_operations/orders/expenses'

test.describe('TC-FREIGHT-030: close preflight, failure state and retry', () => {
  test('blocks on planned expenses, marks the failure visible, then retries idempotently', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Close retry TC ${suffix}`)
    const cleanup: Array<{ path: string; id: string | null }> = []
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: { id: company, kind: 'company' as const, displayName: `Close retry TC ${suffix}` },
        orderType: 'port_import',
        blNumber: `BL-RETRY-${suffix}`,
        cargoDescription: `Retry cargo ${suffix}`,
        pickupLocation: 'Jeddah Islamic Port',
        dropoffLocation: 'Holding yard',
        agreedAmountNet: '1200',
      })
      orderId = order.id
      const vehicleId = await createTransportVehicleFixture(request, token)
      const driverId = await createTransportDriverFixture(request, token)
      const movementId = await createFreightMovementFixture(request, token, order.id, {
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
          ...(step === 'deliver' ? { podReference: `POD-RETRY-${suffix}` } : {}),
        })
        expect(result.ok, `${step}: ${JSON.stringify(result.body)}`).toBeTruthy()
      }

      const vendorId = await createApVendorFixture(request, token)
      cleanup.push({ path: VENDORS, id: vendorId })
      const expenseId = await createFreightExpenseFixture(request, token, order.id, {
        kind: 'yard_storage',
        description: `Planned yard ${suffix}`,
        unitAmountNet: '100',
        vatRate: '15',
      })
      const setVendor = await apiRequest(request, 'PUT', EXPENSES, {
        token,
        data: { id: expenseId, vendorId },
        retryTransport: false,
      })
      expect(setVendor.ok()).toBeTruthy()

      const blocked = await closeFreightOrderFixture(request, token, order.id)
      expect(blocked.status).toBe(409)
      const blockers = (blocked.body as { blockers?: Array<{ code: string }> } | null)?.blockers ?? []
      expect(blockers.map((blocker) => blocker.code)).toContain('expenses_planned')
      const failed = await getFreightOrderFixture(request, token, order.id)
      expect(failed?.close_status).toBe('failed')
      expect(String(failed?.close_error ?? '')).toContain('planned')
      expect(Number(failed?.close_attempt)).toBeGreaterThanOrEqual(1)

      const received = await runFreightExpenseAction(request, token, expenseId, 'receive')
      expect(received.ok, JSON.stringify(received.body)).toBeTruthy()

      const retried = await closeFreightOrderFixture(request, token, order.id, true)
      expect(retried.ok, JSON.stringify(retried.body)).toBeTruthy()
      const closed = await getFreightOrderFixture(request, token, order.id)
      expect(closed?.close_status).toBe('closed')
      expect(Number(closed?.close_attempt)).toBeGreaterThanOrEqual(2)

      const apBills = await getFreightApInvoices(request, token, `FREIGHT-${String(closed?.order_number ?? '')}-E-`)
      const matching = apBills.filter((bill) => String(bill.internal_number).includes(`FREIGHT-${String(closed?.order_number)}-E-`))
      expect(matching).toHaveLength(1)

      const retryAgain = await closeFreightOrderFixture(request, token, order.id, true)
      expect(retryAgain.status).toBe(409)

      const apAfterRetry = await getFreightApInvoices(request, token, `FREIGHT-${String(closed?.order_number ?? '')}-E-`)
      const matchingAfter = apAfterRetry.filter((bill) => String(bill.internal_number).includes(`FREIGHT-${String(closed?.order_number)}-E-`))
      expect(matchingAfter).toHaveLength(1)
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

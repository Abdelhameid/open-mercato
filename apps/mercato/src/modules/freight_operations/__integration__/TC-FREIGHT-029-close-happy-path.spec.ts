import { expect, test, type APIRequestContext } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  assignFreightMovementFixture,
  closeFreightOrderFixture,
  createApVendorFixture,
  createFreightCommissionRuleFixture,
  createFreightExpenseFixture,
  createFreightMovementFixture,
  createFreightOrderFixture,
  createTransportDriverFixture,
  createTransportVehicleFixture,
  deleteFreightEntityIfExists,
  getFreightApInvoices,
  getFreightClientStatement,
  getFreightJobSummary,
  getFreightOrderFixture,
  isoInstant,
  runFreightExpenseAction,
  runFreightMovementAction,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations', 'financial', 'hr_management'],
}

const COMPANIES = '/api/customers/companies'
const VEHICLES = '/api/transport_operations/vehicles'
const DRIVERS = '/api/transport_operations/drivers'
const ORDERS = '/api/freight_operations/orders'
const RULES = '/api/freight_operations/commission-rules'
const VENDORS = '/api/financial/ap/vendors'
const EXPENSES = '/api/freight_operations/orders/expenses'

export async function buildCompletedPortOrder(
  request: APIRequestContext,
  token: string,
  options: { customerId: string; suffix: string; agreedAmountNet: string; withCommissionRule?: boolean },
): Promise<{ orderId: string; movementId: string; ruleId: string | null; driverId: string }> {
  const order = await createFreightOrderFixture(request, token, {
    customerId: options.customerId,
    customerSnapshot: { id: options.customerId, kind: 'company' as const, displayName: `Close TC ${options.suffix}` },
    orderType: 'port_import',
    blNumber: `BL-CLOSE-${options.suffix}`,
    cargoDescription: `Close cargo ${options.suffix}`,
    pickupLocation: 'Jeddah Islamic Port',
    dropoffLocation: 'Holding yard',
    agreedAmountNet: options.agreedAmountNet,
    shipmentWeightKg: '18000',
  })
  let ruleId: string | null = null
  if (options.withCommissionRule) {
    ruleId = await createFreightCommissionRuleFixture(request, token, {
      code: `CLOSE${options.suffix}`.slice(0, 40),
      name: `Close commission ${options.suffix}`,
      basis: 'per_movement',
      rateAmount: '50',
      legType: 'port_to_yard',
      customerId: options.customerId,
      originText: 'Jeddah Islamic Port',
      destinationText: 'Holding yard',
    })
  }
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
      ...(step === 'deliver' ? { podReference: `POD-CLOSE-${options.suffix}` } : {}),
    })
    expect(result.ok, `${step}: ${JSON.stringify(result.body)}`).toBeTruthy()
  }
  return { orderId: order.id, movementId, ruleId, driverId }
}

test.describe('TC-FREIGHT-029: close happy path', () => {
  test('creates the invoice, AP draft, commission, statement and job summary', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Close TC ${suffix}`)
    const cleanup: Array<{ path: string; id: string | null }> = []
    let orderId: string | null = null

    try {
      const built = await buildCompletedPortOrder(request, token, {
        customerId: company,
        suffix,
        agreedAmountNet: '2000',
        withCommissionRule: true,
      })
      orderId = built.orderId
      if (built.ruleId) cleanup.push({ path: RULES, id: built.ruleId })

      const vendorId = await createApVendorFixture(request, token)
      cleanup.push({ path: VENDORS, id: vendorId })
      const expenseId = await createFreightExpenseFixture(request, token, built.orderId, {
        kind: 'yard_storage',
        description: `Yard storage ${suffix}`,
        unitAmountNet: '400',
        vatRate: '15',
        isBillable: true,
        customerChargeNet: '500',
        vendorNameSnapshot: 'QA Yard',
      })
      const updateExpense = await apiRequest(request, 'PUT', EXPENSES, {
        token,
        data: { id: expenseId, vendorId },
        retryTransport: false,
      })
      expect(updateExpense.ok()).toBeTruthy()
      const received = await runFreightExpenseAction(request, token, expenseId, 'receive')
      expect(received.ok, JSON.stringify(received.body)).toBeTruthy()

      const close = await closeFreightOrderFixture(request, token, built.orderId)
      expect(close.ok, JSON.stringify(close.body)).toBeTruthy()
      const closedBody = close.body as Record<string, unknown>
      expect(closedBody.closeStatus).toBe('closed')
      expect(closedBody.salesInvoiceId).toBeTruthy()
      expect(closedBody.salesInvoiceNumber).toBeTruthy()
      expect(Array.isArray(closedBody.apInvoiceIds)).toBeTruthy()
      expect((closedBody.apInvoiceIds as string[]).length).toBe(1)
      expect((closedBody.hrIncentiveIds as string[]).length).toBe(1)
      expect(Array.isArray(closedBody.warnings)).toBeTruthy()

      const stored = await getFreightOrderFixture(request, token, built.orderId)
      expect(stored?.close_status).toBe('closed')
      expect(stored?.status).toBe('invoiced')
      expect(stored?.sales_invoice_id).toBe(closedBody.salesInvoiceId)
      expect(stored?.closed_at).toBeTruthy()

      const apInvoices = await getFreightApInvoices(request, token, 'FREIGHT-')
      const linkedAp = apInvoices.find((invoice) => invoice.id === (closedBody.apInvoiceIds as string[])[0])
      expect(linkedAp).toBeTruthy()
      expect(linkedAp?.vendor_id).toBe(vendorId)
      expect(linkedAp?.subtotal_net_amount).toBe('400.0000')
      expect(['draft', 'posted', 'paid']).toContain(linkedAp?.status)

      const jobSummary = await getFreightJobSummary(request, token, built.orderId)
      expect(jobSummary).toMatchObject({
        orderNumber: expect.any(String),
        movementCount: 1,
        revenueNet: '2000.00',
        apCostNet: '400.00',
        commissionNet: '50.00',
        marginNet: '1550.00',
        marginPercent: '77.50',
      })

      const statement = await getFreightClientStatement(request, token, company)
      const statementData = statement?.statement as Record<string, unknown>
      expect(statementData).toMatchObject({ openingBalance: '0.00', totalDebits: '2300.00', closingBalance: '2300.00' })
      expect((statementData.periodLines as Array<Record<string, unknown>>)[0]).toMatchObject({
        kind: 'invoice',
        debit: '2300.00',
      })
      const jobs = statement?.jobSummary as Record<string, unknown>
      expect((jobs.rows as Array<Record<string, unknown>>)[0]?.orderId).toBe(built.orderId)

      const secondClose = await closeFreightOrderFixture(request, token, built.orderId)
      expect(secondClose.status).toBe(409)

      const movementEdit = await apiRequest(request, 'PUT', '/api/freight_operations/orders/movements', {
        token,
        data: { id: built.movementId, notes: 'should be blocked' },
        retryTransport: false,
      })
      expect(movementEdit.status()).toBe(409)
      const expenseCreate = await apiRequest(request, 'POST', EXPENSES, {
        token,
        data: { orderId: built.orderId, kind: 'toll', description: 'late toll', unitAmountNet: '10' },
        retryTransport: false,
      })
      expect(expenseCreate.status()).toBe(409)
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

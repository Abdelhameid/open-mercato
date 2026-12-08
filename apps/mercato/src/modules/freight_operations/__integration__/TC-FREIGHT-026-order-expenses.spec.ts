import { expect, test } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  createFreightExpenseFixture,
  createFreightOrderFixture,
  deleteFreightEntityIfExists,
  getFreightExpenses,
  isoDate,
  runFreightExpenseAction,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales', 'transport_operations'],
}

const COMPANIES = '/api/customers/companies'
const ORDERS = '/api/freight_operations/orders'
const EXPENSES = '/api/freight_operations/orders/expenses'

/**
 * TC-FREIGHT-026: appointment, parking, yard and carrier costs are tracked on
 * the order, VAT and gross are derived server-side, billable lines carry the
 * customer charge, and the lifecycle (planned -> received -> void/delete) is
 * enforced on the port-import order.
 */
test.describe('TC-FREIGHT-026: order expenses', () => {
  test('records, updates and voids an expense with derived VAT', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Expenses TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Expenses TC ${suffix}` }
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-EXP-${suffix}`,
        cargoDescription: `Expense cargo ${suffix}`,
        agreedAmountNet: '2500',
      })
      orderId = order.id

      const expenseId = await createFreightExpenseFixture(request, token, order.id, {
        kind: 'parking',
        description: `Parking slot ${suffix}`,
        quantity: '2',
        unitAmountNet: '125.50',
        vatRate: '15',
        serviceDate: isoDate(0),
        isBillable: true,
        customerChargeNet: '300',
        invoiceNumber: `INV-YARD-${suffix}`,
        vendorNameSnapshot: 'Jeddah Yard Co',
      })

      const created = await getFreightExpenses(request, token, order.id)
      expect(created).toHaveLength(1)
      expect(created[0]).toMatchObject({
        id: expenseId,
        kind: 'parking',
        status: 'planned',
        quantity: '2.000',
        unitAmountNet: '125.5000',
        netAmount: '251.0000',
        vatRate: '15.00',
        vatAmount: '37.6500',
        grossAmount: '288.6500',
        currencyCode: 'SAR',
        isBillable: true,
        customerChargeNet: '300.0000',
        invoiceNumber: `INV-YARD-${suffix}`,
        vendorNameSnapshot: 'Jeddah Yard Co',
      })

      const updateResponse = await apiRequest(request, 'PUT', EXPENSES, {
        token,
        data: { id: expenseId, description: `Parking slot updated ${suffix}`, unitAmountNet: '100', quantity: '1' },
        retryTransport: false,
      })
      expect(updateResponse.ok()).toBeTruthy()
      const updated = await getFreightExpenses(request, token, order.id)
      expect(updated[0]).toMatchObject({
        description: `Parking slot updated ${suffix}`,
        netAmount: '100.0000',
        vatAmount: '15.0000',
        grossAmount: '115.0000',
      })

      const mismatched = await apiRequest(request, 'POST', EXPENSES, {
        token,
        data: {
          orderId: order.id,
          kind: 'toll',
          description: 'USD toll',
          unitAmountNet: '5',
          currencyCode: 'USD',
        },
        retryTransport: false,
      })
      expect(mismatched.status()).toBe(409)

      const received = await runFreightExpenseAction(request, token, expenseId, 'receive')
      expect(received.ok, JSON.stringify(received.body)).toBeTruthy()
      expect((await getFreightExpenses(request, token, order.id))[0]?.status).toBe('received')

      const deleteReceived = await apiRequest(request, 'DELETE', `${EXPENSES}?id=${encodeURIComponent(expenseId)}`, {
        token,
        retryTransport: false,
      })
      expect(deleteReceived.status()).toBe(409)

      const voided = await runFreightExpenseAction(request, token, expenseId, 'void')
      expect(voided.ok, JSON.stringify(voided.body)).toBeTruthy()
      expect((await getFreightExpenses(request, token, order.id))[0]?.status).toBe('void')

      const voidedAgain = await runFreightExpenseAction(request, token, expenseId, 'void')
      expect(voidedAgain.status).toBe(409)
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })

  test('deletes a planned expense', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Expenses delete TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Expenses delete TC ${suffix}` }
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-EXPD-${suffix}`,
        agreedAmountNet: '1000',
      })
      orderId = order.id
      const expenseId = await createFreightExpenseFixture(request, token, order.id, {
        kind: 'yard_storage',
        description: `Yard storage ${suffix}`,
        unitAmountNet: '400',
        vatRate: '15',
      })
      const response = await apiRequest(request, 'DELETE', `${EXPENSES}?id=${encodeURIComponent(expenseId)}`, {
        token,
        retryTransport: false,
      })
      expect(response.ok()).toBeTruthy()
      expect(await getFreightExpenses(request, token, order.id)).toHaveLength(0)
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

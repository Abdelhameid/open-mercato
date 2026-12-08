import { expect, test } from '@playwright/test'
import { getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  advanceFreightOrderToCompleted,
  createFreightOrderFixture,
  createTransportDriverFixture,
  createTransportVehicleFixture,
  deleteFreightEntityIfExists,
  getFreightClientStatement,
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

function isoDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

test.describe('TC-FREIGHT-031: client statement opening balance', () => {
  test('shows the invoice in the period and carries it as the opening balance afterwards', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Statement TC ${suffix}`)
    const cleanup: Array<{ path: string; id: string | null }> = []
    let orderId: string | null = null

    try {
      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: { id: company, kind: 'company' as const, displayName: `Statement TC ${suffix}` },
        cargoDescription: `Statement cargo ${suffix}`,
        agreedAmountNet: '1000',
      })
      orderId = order.id
      const vehicleId = await createTransportVehicleFixture(request, token)
      const driverId = await createTransportDriverFixture(request, token)
      cleanup.push({ path: VEHICLES, id: vehicleId }, { path: DRIVERS, id: driverId })
      await advanceFreightOrderToCompleted(request, token, order.id, vehicleId, driverId)
      const invoice = await runFreightOrderAction(request, token, order.id, 'invoice')
      expect(invoice.ok, JSON.stringify(invoice.body)).toBeTruthy()

      const inPeriod = await getFreightClientStatement(request, token, company, { from: isoDate(-1), to: isoDate(1) })
      const statement = inPeriod?.statement as Record<string, unknown>
      expect(statement).toMatchObject({ openingBalance: '0.00', totalDebits: '1150.00', closingBalance: '1150.00' })
      expect((statement.periodLines as Array<Record<string, unknown>>).length).toBe(1)
      expect((statement.periodLines as Array<Record<string, unknown>>)[0]).toMatchObject({ kind: 'invoice', currencyCode: 'SAR' })

      const afterPeriod = await getFreightClientStatement(request, token, company, { from: isoDate(1), to: isoDate(2) })
      const after = afterPeriod?.statement as Record<string, unknown>
      expect(after).toMatchObject({ openingBalance: '1150.00', totalDebits: '0.00', totalCredits: '0.00', closingBalance: '1150.00' })
      expect((after.periodLines as Array<Record<string, unknown>>).length).toBe(0)

      const foreign = await getFreightClientStatement(request, token, '00000000-0000-4000-8000-000000000002', { from: isoDate(-30) })
      const foreignStatement = foreign?.statement as Record<string, unknown>
      expect(foreignStatement).toMatchObject({ openingBalance: '0.00', closingBalance: '0.00' })
      expect((foreignStatement.periodLines as Array<Record<string, unknown>>).length).toBe(0)
    } finally {
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const entry of cleanup.reverse()) {
        await deleteFreightEntityIfExists(request, token, entry.path, entry.id)
      }
      await deleteEntityIfExists(request, token, COMPANIES, company)
    }
  })
})

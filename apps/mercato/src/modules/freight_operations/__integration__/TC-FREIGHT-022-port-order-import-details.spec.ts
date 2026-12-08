import { expect, test, type APIRequestContext } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { readJsonSafe } from '@open-mercato/core/helpers/integration/generalFixtures'
import { createCompanyFixture, deleteEntityIfExists } from '@open-mercato/core/helpers/integration/crmFixtures'
import {
  createFreightContainerTypeFixture,
  createFreightOrderFixture,
  createFreightPortFixture,
  deleteFreightEntityIfExists,
  getFreightOrderFixture,
  isoDate,
  uniqueFreightSuffix,
  type FreightContainerTypeFixtureResult,
  type FreightPortFixtureResult,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'customers', 'sales'],
}

const ORDERS = '/api/freight_operations/orders'
const CONTAINERS = '/api/freight_operations/orders/containers'
const OPTIMISTIC_LOCK_HEADER = 'x-om-ext-optimistic-lock-expected-updated-at'

type ContainerListPayload = {
  items?: Array<Record<string, unknown>>
  containerTareTotalKg?: string
  billableWeightKg?: string | null
  shipmentWeightKg?: string | null
}

function portSnapshot(port: FreightPortFixtureResult): Record<string, unknown> {
  return { id: port.id, code: port.code, name: port.name, countryCode: port.countryCode }
}

function containerSnapshot(type: FreightContainerTypeFixtureResult): Record<string, unknown> {
  return { id: type.id, code: type.code, name: type.name, tareWeightKg: type.tareWeightKg }
}

/**
 * TC-FREIGHT-022: a port-import order carries the B/L header, the port
 * snapshots and a container set, and the billable weight follows the
 * cargo + tare rule until the operator overrides it.
 */
test.describe('TC-FREIGHT-022: port-import order details', () => {
  test('stores B/L data and derives the billable weight from containers', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()
    const company = await createCompanyFixture(request, token, `Port order TC ${suffix}`)
    const snapshot = { id: company, kind: 'company' as const, displayName: `Port order TC ${suffix}` }

    let orderId: string | null = null
    const portIds: string[] = []
    const typeIds: string[] = []

    try {
      const loadingPort = await createFreightPortFixture(request, token)
      portIds.push(loadingPort.id)
      const dischargePort = await createFreightPortFixture(request, token)
      portIds.push(dischargePort.id)
      const type20 = await createFreightContainerTypeFixture(request, token, { tareWeightKg: '2200' })
      typeIds.push(type20.id)
      const type40 = await createFreightContainerTypeFixture(request, token, { tareWeightKg: '3900' })
      typeIds.push(type40.id)

      const order = await createFreightOrderFixture(request, token, {
        customerId: company,
        customerSnapshot: snapshot,
        orderType: 'port_import',
        blNumber: `BL-${suffix}`,
        blIssueDate: isoDate(-2),
        importerName: 'QA Importer',
        shippingLine: 'QA Shipping Line',
        vesselName: 'QA Vessel',
        voyageNumber: 'V-001',
        countryOfOrigin: 'CN',
        portOfLoadingId: loadingPort.id,
        portOfLoadingSnapshot: portSnapshot(loadingPort),
        portOfDischargeId: dischargePort.id,
        portOfDischargeSnapshot: portSnapshot(dischargePort),
        shipmentWeightKg: '18000',
        includeContainerTare: true,
        cargoDescription: `Port cargo ${suffix}`,
        pickupLocation: loadingPort.name,
        dropoffLocation: 'Riyadh DC',
        agreedAmountNet: '2500',
      })
      orderId = order.id
      expect(order.orderNumber, 'port orders use the FP sequence').toMatch(/^FP-/)

      const stored = await getFreightOrderFixture(request, token, order.id)
      expect(stored?.order_type).toBe('port_import')
      expect(stored?.bl_number).toBe(`BL-${suffix}`)
      expect(stored?.country_of_origin).toBe('CN')
      expect(stored?.port_of_discharge_snapshot).toMatchObject({ id: dischargePort.id, code: dischargePort.code })
      expect(stored?.container_tare_total_kg).toBe('0.000')
      expect(stored?.billable_weight_kg).toBe('18000.000')

      const optimisticHeader = String(stored?.updatedAt ?? stored?.updated_at ?? '')
      expect(optimisticHeader.length, 'order exposes its updatedAt version').toBeGreaterThan(0)

      const saved = await apiRequest(request, 'POST', CONTAINERS, {
        token,
        headers: { [OPTIMISTIC_LOCK_HEADER]: optimisticHeader },
        data: {
          id: order.id,
          containers: [
            {
              containerTypeId: type20.id,
              containerTypeSnapshot: containerSnapshot(type20),
              containerNumber: `QAC${suffix}1`,
              sealNumber: 'SEAL-1',
              tareWeightKg: type20.tareWeightKg,
              grossWeightKg: '12000',
            },
            {
              containerTypeId: type40.id,
              containerTypeSnapshot: containerSnapshot(type40),
              containerNumber: `QAC${suffix}2`,
              sealNumber: 'SEAL-2',
              tareWeightKg: type40.tareWeightKg,
              grossWeightKg: '16000',
            },
          ],
        },
      })
      const savedBody = await readJsonSafe<ContainerListPayload>(saved)
      expect(saved.ok(), `containers save failed: ${saved.status()} ${JSON.stringify(savedBody)}`).toBeTruthy()
      expect(savedBody?.containerTareTotalKg).toBe('6100.000')
      expect(savedBody?.billableWeightKg).toBe('24100.000')

      const listResponse = await apiRequest(request, 'GET', `${CONTAINERS}?orderId=${encodeURIComponent(order.id)}`, { token })
      const list = await readJsonSafe<ContainerListPayload>(listResponse)
      expect(list?.items).toHaveLength(2)
      expect(list?.containerTareTotalKg).toBe('6100.000')
      expect(list?.billableWeightKg).toBe('24100.000')
      const payloads = (list?.items ?? []).map((item) => item.payloadWeightKg)
      expect(payloads).toEqual(expect.arrayContaining(['9800.000', '12100.000']))

      const stale = await apiRequest(request, 'POST', CONTAINERS, {
        token,
        headers: { [OPTIMISTIC_LOCK_HEADER]: optimisticHeader },
        data: { id: order.id, containers: [] },
      })
      expect(stale.status(), 'a stale order version is rejected').toBe(409)

      const updated = await apiRequest(request, 'PUT', ORDERS, {
        token,
        data: { id: order.id, includeContainerTare: false },
      })
      expect(updated.ok(), `order update failed: ${updated.status()}`).toBeTruthy()
      const afterToggle = await getFreightOrderFixture(request, token, order.id)
      expect(afterToggle?.billable_weight_kg).toBe('18000.000')
      expect(afterToggle?.container_tare_total_kg).toBe('6100.000')
    } finally {
      if (orderId) {
        await apiRequest(request, 'POST', CONTAINERS, { token, data: { id: orderId, containers: [] } }).catch(() => undefined)
      }
      await deleteFreightEntityIfExists(request, token, ORDERS, orderId)
      for (const id of typeIds) {
        await deleteFreightEntityIfExists(request, token, '/api/freight_operations/container-types', id)
      }
      for (const id of portIds) {
        await deleteFreightEntityIfExists(request, token, '/api/freight_operations/ports', id)
      }
      await deleteEntityIfExists(request, token, '/api/customers/companies', company)
    }
  })
})

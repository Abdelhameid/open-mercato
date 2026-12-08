import { expect, test, type APIRequestContext } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { readJsonSafe } from '@open-mercato/core/helpers/integration/generalFixtures'
import {
  createFreightCarrierFixture,
  createFreightContainerTypeFixture,
  createFreightPortFixture,
  deleteFreightEntityIfExists,
  uniqueFreightSuffix,
} from '@open-mercato/core/helpers/integration/freightFixtures'

export const integrationMeta = {
  dependsOnModules: ['freight_operations'],
}

const PORTS = '/api/freight_operations/ports'
const CONTAINER_TYPES = '/api/freight_operations/container-types'
const CARRIERS = '/api/freight_operations/carriers'

type ListPayload = { items?: Array<Record<string, unknown>> }

async function findById(request: APIRequestContext, token: string, path: string, id: string) {
  const response = await apiRequest(request, 'GET', `${path}?ids=${encodeURIComponent(id)}&pageSize=1`, { token })
  const payload = await readJsonSafe<ListPayload>(response)
  return payload?.items?.[0] ?? null
}

test.describe('TC-FREIGHT-023: port-import master data', () => {
  test('creates, updates and deletes ports, container types and carriers', async ({ request }) => {
    const token = await getAuthToken(request)
    const suffix = uniqueFreightSuffix()

    let portId: string | null = null
    let containerTypeId: string | null = null
    let carrierId: string | null = null

    try {
      const port = await createFreightPortFixture(request, token)
      portId = port.id
      const storedPort = await findById(request, token, PORTS, port.id)
      expect(storedPort?.code).toBe(port.code)
      expect(storedPort?.country_code).toBe('SA')
      expect(storedPort?.port_type).toBe('sea')

      const portUpdate = await apiRequest(request, 'PUT', PORTS, {
        token,
        data: { id: port.id, name: `Updated port ${suffix}`, city: 'Dammam', portType: 'dry_port' },
      })
      expect(portUpdate.ok(), `port update failed: ${portUpdate.status()}`).toBeTruthy()
      const updatedPort = await findById(request, token, PORTS, port.id)
      expect(updatedPort?.name).toBe(`Updated port ${suffix}`)
      expect(updatedPort?.port_type).toBe('dry_port')

      const containerType = await createFreightContainerTypeFixture(request, token, { tareWeightKg: '2200' })
      containerTypeId = containerType.id
      const storedType = await findById(request, token, CONTAINER_TYPES, containerType.id)
      expect(storedType?.tare_weight_kg).toBe('2200.000')
      const typeUpdate = await apiRequest(request, 'PUT', CONTAINER_TYPES, {
        token,
        data: { id: containerType.id, tareWeightKg: '2300' },
      })
      expect(typeUpdate.ok(), `container type update failed: ${typeUpdate.status()}`).toBeTruthy()
      expect((await findById(request, token, CONTAINER_TYPES, containerType.id))?.tare_weight_kg).toBe('2300.000')

      carrierId = await createFreightCarrierFixture(request, token)
      const storedCarrier = await findById(request, token, CARRIERS, carrierId)
      expect(storedCarrier?.is_active).not.toBe(false)
      const carrierUpdate = await apiRequest(request, 'PUT', CARRIERS, {
        token,
        data: { id: carrierId, isActive: false },
      })
      expect(carrierUpdate.ok(), `carrier update failed: ${carrierUpdate.status()}`).toBeTruthy()
      expect((await findById(request, token, CARRIERS, carrierId))?.is_active).toBe(false)

      const portDelete = await apiRequest(request, 'DELETE', `${PORTS}?id=${encodeURIComponent(port.id)}`, { token })
      expect(portDelete.ok(), `port delete failed: ${portDelete.status()}`).toBeTruthy()
      expect(await findById(request, token, PORTS, port.id)).toBeNull()
      portId = null
    } finally {
      await deleteFreightEntityIfExists(request, token, PORTS, portId)
      await deleteFreightEntityIfExists(request, token, CONTAINER_TYPES, containerTypeId)
      await deleteFreightEntityIfExists(request, token, CARRIERS, carrierId)
    }
  })
})

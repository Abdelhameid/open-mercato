import { expect, test } from '@playwright/test'
import { apiRequest, getAuthToken } from '@open-mercato/core/helpers/integration/api'
import { apiRequestWithSelectedOrg } from '@open-mercato/core/helpers/integration/authFixtures'
import {
  deleteGeneralEntityIfExists,
  expectId,
  getTokenContext,
  readJsonSafe,
} from '@open-mercato/core/helpers/integration/generalFixtures'
import { login } from '@open-mercato/core/modules/core/__integration__/helpers/auth'

export const integrationMeta = {
  dependsOnModules: ['freight_operations', 'directory'],
}

type DriverManifestBody = {
  name?: string
  short_name?: string
  start_url?: string
  scope?: string
  icons?: Array<{ src?: string }>
}

const MANIFEST = '/api/freight_operations/driver/manifest'

test.describe('TC-FREIGHT-034: driver manifest branding', () => {
  test('returns the global fallback manifest without a session', async ({ request }) => {
    test.setTimeout(60_000)
    const baseUrl = process.env.BASE_URL?.trim() || 'http://localhost:3000'
    const response = await request.get(`${baseUrl}${MANIFEST}`)
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toContain('application/manifest+json')

    const body = await readJsonSafe<DriverManifestBody>(response)
    const appName = process.env.APP_NAME?.trim() || 'Open Mercato'
    const appIcon = process.env.APP_ICON_URL?.trim() || '/open-mercato.svg'

    expect(body?.name).toBe(`${appName} Driver`)
    expect(body?.short_name).toBe('Driver')
    expect(body?.start_url).toBe('/backend/driver')
    expect(body?.scope).toBe('/backend/driver')
    expect(body?.icons?.[0]?.src).toBe(appIcon)
  })

  test('uses the selected organization name and logo for a signed-in user', async ({ request }) => {
    test.setTimeout(60_000)
    let token: string | null = null
    let organizationId: string | null = null
    const stamp = Date.now()
    const organizationName = `QA TC-FREIGHT-034 ${stamp}`
    const logoUrl = `https://example.com/aya/qa-driver-logo-${stamp}.png`

    try {
      token = await getAuthToken(request, 'superadmin')
      const { tenantId } = getTokenContext(token)

      const createResponse = await apiRequest(request, 'POST', '/api/directory/organizations', {
        token,
        data: { name: organizationName, tenantId },
      })
      expect(createResponse.status(), 'POST /api/directory/organizations should return 201').toBe(201)
      const createBody = await readJsonSafe<{ id?: string }>(createResponse)
      organizationId = expectId(createBody?.id, 'Organization creation response should include id')

      const brandingResponse = await apiRequestWithSelectedOrg(
        request,
        'PUT',
        '/api/directory/organization-branding',
        { token, selectedOrgId: organizationId, data: { logoUrl } },
      )
      expect(brandingResponse.status(), 'PUT /api/directory/organization-branding should return 200').toBe(200)

      const manifestResponse = await apiRequestWithSelectedOrg(
        request,
        'GET',
        MANIFEST,
        { token, selectedOrgId: organizationId },
      )
      expect(manifestResponse.status()).toBe(200)
      const manifest = await readJsonSafe<DriverManifestBody>(manifestResponse)
      expect(manifest?.name).toBe(`${organizationName} Driver`)
      expect(manifest?.icons?.[0]?.src).toBe(logoUrl)
    } finally {
      await deleteGeneralEntityIfExists(request, token, '/api/directory/organizations', organizationId)
    }
  })

  test('driver workspace registers the dynamic manifest link', async ({ page }) => {
    test.setTimeout(60_000)
    await login(page, 'superadmin')
    await page.goto('/backend/driver')

    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
      'href',
      '/api/freight_operations/driver/manifest',
    )
  })
})

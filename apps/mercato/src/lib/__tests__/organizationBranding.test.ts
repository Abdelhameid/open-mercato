import type { AwilixContainer } from 'awilix'
import type { AuthContext } from '@open-mercato/shared/lib/auth/server'
import { resolveFeatureCheckContext } from '@open-mercato/core/modules/directory/utils/organizationScope'
import { findOneWithDecryption } from '@open-mercato/shared/lib/encryption/find'
import { resolveOrganizationBranding } from '../organizationBranding'

jest.mock('@open-mercato/core/modules/directory/utils/organizationScope', () => ({
  resolveFeatureCheckContext: jest.fn(),
}))

jest.mock('@open-mercato/shared/lib/encryption/find', () => ({
  findOneWithDecryption: jest.fn(),
}))

const mockedResolveFeatureCheckContext = resolveFeatureCheckContext as jest.MockedFunction<typeof resolveFeatureCheckContext>
const mockedFindOneWithDecryption = findOneWithDecryption as jest.MockedFunction<typeof findOneWithDecryption>

function createContainer(): AwilixContainer {
  return { resolve: jest.fn(() => ({})) } as unknown as AwilixContainer
}

const auth = { sub: 'user-1', tenantId: 'tenant-1', orgId: 'org-1' } as AuthContext

describe('organization branding resolution', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockedResolveFeatureCheckContext.mockResolvedValue({
      organizationId: 'org-1',
      scope: { selectedId: 'org-1', filterIds: ['org-1'], allowedIds: ['org-1'], tenantId: 'tenant-1' },
      allowedOrganizationIds: ['org-1'],
    } as never)
  })

  it('returns the organization name and logo', async () => {
    mockedFindOneWithDecryption.mockResolvedValue({
      id: 'org-1',
      name: 'Aya Logistics',
      logoUrl: 'https://cdn.example.com/logo.png',
      logoPreserveAspectRatio: true,
    } as never)

    await expect(resolveOrganizationBranding({ container: createContainer(), auth })).resolves.toEqual({
      organizationId: 'org-1',
      tenantId: 'tenant-1',
      organizationName: 'Aya Logistics',
      logoUrl: 'https://cdn.example.com/logo.png',
      logoPreserveAspectRatio: true,
    })
  })

  it('drops an icon URL that the browser CSP would block', async () => {
    mockedFindOneWithDecryption.mockResolvedValue({
      id: 'org-1',
      name: 'Aya Logistics',
      logoUrl: 'http://cdn.example.com/logo.png',
      logoPreserveAspectRatio: false,
    } as never)

    const branding = await resolveOrganizationBranding({ container: createContainer(), auth })
    expect(branding?.logoUrl).toBeNull()
  })

  it('returns null without an authenticated user or on lookup failure', async () => {
    await expect(resolveOrganizationBranding({ container: createContainer(), auth: null })).resolves.toBeNull()

    mockedFindOneWithDecryption.mockRejectedValueOnce(new Error('database unavailable'))
    await expect(resolveOrganizationBranding({ container: createContainer(), auth })).resolves.toBeNull()
  })
})

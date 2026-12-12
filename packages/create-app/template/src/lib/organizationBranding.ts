import type { AwilixContainer } from 'awilix'
import type { EntityManager } from '@mikro-orm/postgresql'
import { Organization } from '@open-mercato/core/modules/directory/data/entities'
import { resolveFeatureCheckContext } from '@open-mercato/core/modules/directory/utils/organizationScope'
import type { AuthContext } from '@open-mercato/shared/lib/auth/server'
import { findOneWithDecryption } from '@open-mercato/shared/lib/encryption/find'
import { isSafeIconUrl } from './appBranding'

export type OrganizationBrandingRequest = {
  cookies?: { get: (name: string) => { value: string } | undefined }
  headers?: { get: (name: string) => string | null }
}

export type OrganizationBranding = {
  organizationId: string
  tenantId: string
  organizationName: string
  logoUrl: string | null
  logoPreserveAspectRatio: boolean
}

export async function resolveOrganizationBranding(input: {
  container: AwilixContainer
  auth: AuthContext | null | undefined
  request?: OrganizationBrandingRequest
}): Promise<OrganizationBranding | null> {
  if (!input.auth?.sub) return null
  try {
    const { organizationId, scope } = await resolveFeatureCheckContext({
      container: input.container,
      auth: input.auth,
      request: input.request,
    })
    const tenantId = scope.tenantId ?? input.auth.tenantId ?? null
    if (!organizationId || !tenantId) return null

    const em = input.container.resolve<EntityManager>('em')
    const record = await findOneWithDecryption(
      em,
      Organization,
      { id: organizationId, tenant: tenantId, deletedAt: null } as never,
      undefined,
      { tenantId, organizationId },
    )
    if (!record) return null

    const organization = record as Organization
    const logoUrl = isSafeIconUrl(organization.logoUrl) ? organization.logoUrl.trim() : null
    return {
      organizationId: organization.id,
      tenantId,
      organizationName: organization.name,
      logoUrl,
      logoPreserveAspectRatio: Boolean(organization.logoPreserveAspectRatio),
    }
  } catch {
    return null
  }
}

import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { bootstrap } from '@/bootstrap'
import { getAuthFromCookies } from '@open-mercato/shared/lib/auth/server'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import { resolveOrganizationBranding } from './organizationBranding'

export const resolveCurrentOrganizationBranding = cache(async () => {
  try {
    const cookieStore = await cookies()
    if (!cookieStore.get('auth_token')?.value) return null
    bootstrap()
    const auth = await getAuthFromCookies()
    if (!auth?.sub) return null
    const container = await createRequestContainer()
    const headerStore = await headers()
    return await resolveOrganizationBranding({
      container,
      auth,
      request: { cookies: cookieStore, headers: headerStore },
    })
  } catch {
    return null
  }
})

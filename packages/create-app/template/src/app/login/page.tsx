import { Suspense } from 'react'
import LoginPage from '@open-mercato/core/modules/auth/frontend/login'
import { resolveConfiguredAppIconUrl, resolveConfiguredAppName } from '@/lib/appBranding'

export default function LoginRoutePage() {
  const brandName = resolveConfiguredAppName() ?? undefined
  const logoUrl = resolveConfiguredAppIconUrl() ?? undefined
  return (
    // LoginPage reads query params with useSearchParams; keep this boundary so
    // static builds can prerender the route and hydrate the client-only params.
    <Suspense fallback={null}>
      <LoginPage brandName={brandName} logoUrl={logoUrl} />
    </Suspense>
  )
}

import { z } from 'zod'
import type { OpenApiRouteDoc } from '@open-mercato/shared/lib/openapi'
import { createRequestContainer } from '@open-mercato/shared/lib/di/container'
import { getAuthFromRequest } from '@open-mercato/shared/lib/auth/server'
import { resolveAppIconUrl, resolveAppName } from '@/lib/appBranding'
import { resolveOrganizationBranding } from '@/lib/organizationBranding'
import { buildDriverManifest } from '../../../lib/driverManifest'

export const metadata = {
  path: '/freight_operations/driver/manifest',
  GET: { requireAuth: false },
}

export async function GET(req: Request) {
  let organizationName: string | null = null
  let logoUrl: string | null = null
  try {
    const auth = await getAuthFromRequest(req)
    if (auth?.sub) {
      const container = await createRequestContainer()
      const branding = await resolveOrganizationBranding({ container, auth, request: req })
      organizationName = branding?.organizationName ?? null
      logoUrl = branding?.logoUrl ?? null
    }
  } catch {
    // Anonymous and failed-scope requests still receive a valid installable manifest.
  }

  const manifest = buildDriverManifest({
    appName: resolveAppName(),
    appIconUrl: resolveAppIconUrl(),
    organizationName,
    logoUrl,
  })

  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'content-type': 'application/manifest+json; charset=utf-8',
      'cache-control': 'private, no-store',
    },
  })
}

export const openApi: OpenApiRouteDoc = {
  tag: 'Freight Operations',
  summary: 'Driver PWA manifest',
  methods: {
    GET: {
      summary: 'Return the installable driver app manifest, branded by the signed-in organization',
      responses: [
        {
          status: 200,
          description: 'Web app manifest',
          schema: z.object({
            name: z.string(),
            short_name: z.string(),
            description: z.string(),
            start_url: z.string(),
            scope: z.string(),
            display: z.literal('standalone'),
            background_color: z.string(),
            theme_color: z.string(),
            icons: z.array(z.object({
              src: z.string(),
              sizes: z.string(),
              type: z.string().optional(),
              purpose: z.literal('any'),
            })),
          }),
        },
      ],
    },
  },
}

export type DriverManifestInput = {
  appName: string
  appIconUrl: string
  organizationName?: string | null
  logoUrl?: string | null
}

export type DriverManifest = {
  name: string
  short_name: string
  description: string
  start_url: string
  scope: string
  display: 'standalone'
  background_color: string
  theme_color: string
  icons: Array<{
    src: string
    sizes: string
    type?: string
    purpose: 'any'
  }>
}

function normalizeValue(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function resolveIconType(url: string): string | undefined {
  const path = url.split('?')[0].split('#')[0].toLowerCase()
  if (path.endsWith('.svg')) return 'image/svg+xml'
  if (path.endsWith('.png')) return 'image/png'
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg'
  if (path.endsWith('.webp')) return 'image/webp'
  if (path.endsWith('.gif')) return 'image/gif'
  if (path.endsWith('.avif')) return 'image/avif'
  return undefined
}

export function buildDriverManifest(input: DriverManifestInput): DriverManifest {
  const appName = normalizeValue(input.appName) ?? 'Open Mercato'
  const organizationName = normalizeValue(input.organizationName)
  const iconUrl = normalizeValue(input.logoUrl) ?? normalizeValue(input.appIconUrl) ?? '/open-mercato.svg'
  const iconType = resolveIconType(iconUrl)

  return {
    name: organizationName ? `${organizationName} Driver` : `${appName} Driver`,
    short_name: 'Driver',
    description: 'Assigned trips, deliveries, rest breaks and SOS.',
    start_url: '/backend/driver',
    scope: '/backend/driver',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0f172a',
    icons: [
      {
        src: iconUrl,
        sizes: 'any',
        ...(iconType ? { type: iconType } : {}),
        purpose: 'any',
      },
    ],
  }
}

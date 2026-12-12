export const DEFAULT_APP_NAME = 'Open Mercato'
export const DEFAULT_APP_ICON_URL = '/open-mercato.svg'

type EnvLookup = Record<string, string | undefined>

function normalizeValue(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function resolveAppName(fallback?: string | null, env: EnvLookup = process.env): string {
  return normalizeValue(env.APP_NAME) ?? normalizeValue(fallback) ?? DEFAULT_APP_NAME
}

export function resolveAppIconUrl(fallback?: string | null, env: EnvLookup = process.env): string {
  return normalizeValue(env.APP_ICON_URL) ?? normalizeValue(fallback) ?? DEFAULT_APP_ICON_URL
}

export function resolveConfiguredAppName(env: EnvLookup = process.env): string | null {
  return normalizeValue(env.APP_NAME)
}

export function resolveConfiguredAppIconUrl(env: EnvLookup = process.env): string | null {
  return normalizeValue(env.APP_ICON_URL)
}

export function isSafeIconUrl(value: string | null | undefined): value is string {
  const normalized = normalizeValue(value)
  if (!normalized) return false
  if (normalized.startsWith('https://')) return true
  return normalized.startsWith('/') && !normalized.startsWith('//')
}

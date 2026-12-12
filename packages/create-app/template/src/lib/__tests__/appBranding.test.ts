import {
  DEFAULT_APP_ICON_URL,
  DEFAULT_APP_NAME,
  isSafeIconUrl,
  resolveAppIconUrl,
  resolveAppName,
  resolveConfiguredAppIconUrl,
  resolveConfiguredAppName,
} from '../appBranding'

describe('app branding config', () => {
  it('prefers APP_NAME and trims surrounding whitespace', () => {
    expect(resolveAppName('Fallback', { APP_NAME: '  Aya ERP  ' })).toBe('Aya ERP')
    expect(resolveAppName('  Fallback  ', {})).toBe('Fallback')
    expect(resolveAppName(undefined, {})).toBe(DEFAULT_APP_NAME)
    expect(resolveAppName(undefined, { APP_NAME: '   ' })).toBe(DEFAULT_APP_NAME)
  })

  it('prefers APP_ICON_URL and falls back to the default icon', () => {
    expect(resolveAppIconUrl('/fallback.svg', { APP_ICON_URL: ' https://cdn.example.com/icon.png ' }))
      .toBe('https://cdn.example.com/icon.png')
    expect(resolveAppIconUrl('/fallback.svg', {})).toBe('/fallback.svg')
    expect(resolveAppIconUrl(undefined, {})).toBe(DEFAULT_APP_ICON_URL)
  })

  it('exposes configured values as null when unset', () => {
    expect(resolveConfiguredAppName({ APP_NAME: ' Aya ERP ' })).toBe('Aya ERP')
    expect(resolveConfiguredAppName({})).toBeNull()
    expect(resolveConfiguredAppIconUrl({ APP_ICON_URL: '/aya.svg' })).toBe('/aya.svg')
    expect(resolveConfiguredAppIconUrl({})).toBeNull()
  })

  it('accepts only same-origin paths and https icons', () => {
    expect(isSafeIconUrl('https://cdn.example.com/logo.png')).toBe(true)
    expect(isSafeIconUrl('/aya.svg')).toBe(true)
    expect(isSafeIconUrl('/api/attachments/file/123')).toBe(true)
    expect(isSafeIconUrl('http://cdn.example.com/logo.png')).toBe(false)
    expect(isSafeIconUrl('//cdn.example.com/logo.png')).toBe(false)
    expect(isSafeIconUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeIconUrl('')).toBe(false)
  })
})

import { buildDriverManifest } from '../driverManifest'

describe('driver PWA manifest builder', () => {
  it('brands the installed app with the organization name and logo', () => {
    const manifest = buildDriverManifest({
      appName: 'Aya ERP',
      appIconUrl: '/open-mercato.svg',
      organizationName: 'Aya Logistics',
      logoUrl: 'https://cdn.example.com/logo.png',
    })

    expect(manifest.name).toBe('Aya Logistics Driver')
    expect(manifest.short_name).toBe('Driver')
    expect(manifest.start_url).toBe('/backend/driver')
    expect(manifest.scope).toBe('/backend/driver')
    expect(manifest.icons).toEqual([{
      src: 'https://cdn.example.com/logo.png',
      sizes: 'any',
      type: 'image/png',
      purpose: 'any',
    }])
  })

  it('falls back to the global app name and icon', () => {
    const manifest = buildDriverManifest({
      appName: 'Aya ERP',
      appIconUrl: '/aya.svg',
      organizationName: '   ',
      logoUrl: null,
    })

    expect(manifest.name).toBe('Aya ERP Driver')
    expect(manifest.icons[0]?.src).toBe('/aya.svg')
    expect(manifest.icons[0]?.type).toBe('image/svg+xml')
  })

  it('omits the icon type when the extension is unknown', () => {
    const manifest = buildDriverManifest({
      appName: 'Aya ERP',
      appIconUrl: 'https://cdn.example.com/icon?id=1',
    })

    expect(manifest.icons[0]?.src).toBe('https://cdn.example.com/icon?id=1')
    expect(manifest.icons[0]).not.toHaveProperty('type')
  })
})

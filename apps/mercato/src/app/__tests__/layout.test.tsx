/**
 * @jest-environment node
 */

import * as React from 'react'
import type { ReactElement, ReactNode } from 'react'

jest.mock('next/font/google', () => ({
  Geist: () => ({ variable: 'geist-sans' }),
  Geist_Mono: () => ({ variable: 'geist-mono' }),
}))

jest.mock('../globals.css', () => ({}))

jest.mock('@/bootstrap', () => ({
  bootstrap: jest.fn(),
}))

jest.mock('@open-mercato/shared/lib/i18n/server', () => ({
  registerAppDictionaryLoader: jest.fn(),
  detectLocale: jest.fn(async () => 'en'),
  loadDictionary: jest.fn(async () => ({ common: 'value' })),
  resolveSupportedLocalesForRequest: jest.fn(async () => ['en', 'ar']),
}))

jest.mock('@/components/AppProviders', () => ({
  AppProviders: ({ children, ...props }: { children: ReactNode } & Record<string, unknown>) =>
    React.createElement('app-providers', { ...props }, children),
}))

jest.mock('@/lib/appBranding.server', () => ({
  resolveCurrentOrganizationBranding: jest.fn(async () => null),
}))

jest.mock('@/lib/metadata', () => ({
  resolveLocalizedAppMetadata: jest.fn(async () => ({
    title: 'Open Mercato',
    description: 'AI-supportive, modular ERP foundation for product & service companies',
  })),
}))

function findElementByType(node: ReactNode, targetType: unknown): ReactElement | null {
  if (!node || typeof node !== 'object') {
    return null
  }

  const element = node as ReactElement<{ children?: ReactNode }>
  if (element.type === targetType) {
    return element
  }

  const children = element.props?.children
  if (Array.isArray(children)) {
    for (const child of children) {
      const match = findElementByType(child, targetType)
      if (match) {
        return match
      }
    }
    return null
  }

  return findElementByType(children, targetType)
}

describe('RootLayout', () => {
  const originalDemoMode = process.env.DEMO_MODE
  const originalIntegrationFlag = process.env.OM_INTEGRATION_TEST
  const originalAppName = process.env.APP_NAME
  const originalAppIconUrl = process.env.APP_ICON_URL

  afterEach(() => {
    if (originalDemoMode === undefined) {
      delete process.env.DEMO_MODE
    } else {
      process.env.DEMO_MODE = originalDemoMode
    }

    if (originalIntegrationFlag === undefined) {
      delete process.env.OM_INTEGRATION_TEST
    } else {
      process.env.OM_INTEGRATION_TEST = originalIntegrationFlag
    }

    if (originalAppName === undefined) {
      delete process.env.APP_NAME
    } else {
      process.env.APP_NAME = originalAppName
    }

    if (originalAppIconUrl === undefined) {
      delete process.env.APP_ICON_URL
    } else {
      process.env.APP_ICON_URL = originalAppIconUrl
    }

    jest.resetModules()
  })

  it('disables notice bars when OM_INTEGRATION_TEST is true', async () => {
    process.env.DEMO_MODE = 'true'
    process.env.OM_INTEGRATION_TEST = 'true'

    const { default: RootLayout } = await import('../layout')
    const { AppProviders } = await import('@/components/AppProviders')
    const tree = await RootLayout({ children: 'child' })
    const appProviders = findElementByType(tree, AppProviders)

    expect(appProviders).not.toBeNull()
    expect(appProviders?.props.demoModeEnabled).toBe(true)
    expect(appProviders?.props.noticeBarsEnabled).toBe(false)
  })

  it('resolves the served locale set on the server and hands it to the client provider', async () => {
    const { default: RootLayout } = await import('../layout')
    const { AppProviders } = await import('@/components/AppProviders')
    const i18nServer = await import('@open-mercato/shared/lib/i18n/server')
    const tree = await RootLayout({ children: 'child' })
    const appProviders = findElementByType(tree, AppProviders)

    // The client bundle can read neither the app registry nor tenant config, so
    // the set has to travel down as a prop.
    expect(appProviders?.props.supportedLocales).toEqual(['en', 'ar'])
    expect(i18nServer.detectLocale).toHaveBeenCalledWith({
      supportedLocales: ['en', 'ar'],
    })
  })

  it('keeps notice bars enabled outside integration mode', async () => {
    process.env.DEMO_MODE = 'false'
    delete process.env.OM_INTEGRATION_TEST

    const { default: RootLayout } = await import('../layout')
    const { AppProviders } = await import('@/components/AppProviders')
    const tree = await RootLayout({ children: 'child' })
    const appProviders = findElementByType(tree, AppProviders)

    expect(appProviders).not.toBeNull()
    expect(appProviders?.props.demoModeEnabled).toBe(false)
    expect(appProviders?.props.noticeBarsEnabled).toBe(true)
  })

  it('renders the active locale direction on the document element', async () => {
    const { default: RootLayout } = await import('../layout')
    const tree = await RootLayout({ children: 'child' })
    const html = findElementByType(tree, 'html') as unknown as ReactElement<{ dir?: string }> | null

    // Every page inherits this attribute; without it a right-to-left dictionary
    // renders as a left-to-right document.
    expect(html?.props.dir).toBe('ltr')
  })

  it('renders dir="rtl" for Arabic and hands the same value to the client provider', async () => {
    const { default: RootLayout } = await import('../layout')
    const { AppProviders } = await import('@/components/AppProviders')
    const i18nServer = await import('@open-mercato/shared/lib/i18n/server')
    ;(i18nServer.detectLocale as jest.Mock).mockResolvedValueOnce('ar')

    const tree = await RootLayout({ children: 'child' })
    const html = findElementByType(tree, 'html') as unknown as ReactElement<{ dir?: string }> | null
    const appProviders = findElementByType(tree, AppProviders)

    expect(html?.props.dir).toBe('rtl')
    expect(appProviders?.props.direction).toBe('rtl')
  })

  it('uses the signed-in organization logo as the favicon', async () => {
    const branding = await import('@/lib/appBranding.server')
    ;(branding.resolveCurrentOrganizationBranding as jest.Mock).mockResolvedValueOnce({
      logoUrl: 'https://cdn.example.com/organization-logo.png',
    })

    const { generateMetadata } = await import('../layout')
    const metadata = await generateMetadata()

    expect(metadata.icons).toEqual({ icon: 'https://cdn.example.com/organization-logo.png' })
  })

  it('falls back to APP_ICON_URL when no organization logo is available', async () => {
    process.env.APP_ICON_URL = 'https://cdn.example.com/fallback-icon.png'

    const { generateMetadata } = await import('../layout')
    const metadata = await generateMetadata()

    expect(metadata.icons).toEqual({ icon: 'https://cdn.example.com/fallback-icon.png' })
  })
})

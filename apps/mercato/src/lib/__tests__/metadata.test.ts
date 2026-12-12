import { resolveLocalizedAppMetadata, resolveLocalizedTitleMetadata } from '../metadata'

jest.mock('@open-mercato/shared/lib/i18n/server', () => ({
  resolveTranslations: async () => ({
    t: (_key: string, fallback: string) => fallback,
  }),
}))

describe('localized app metadata', () => {
  const originalAppName = process.env.APP_NAME

  afterEach(() => {
    if (originalAppName === undefined) {
      delete process.env.APP_NAME
    } else {
      process.env.APP_NAME = originalAppName
    }
  })

  it('uses APP_NAME for the document title', async () => {
    process.env.APP_NAME = 'Aya ERP'
    await expect(resolveLocalizedAppMetadata()).resolves.toMatchObject({ title: 'Aya ERP' })
  })

  it('keeps the localized fallback when APP_NAME is unset', async () => {
    delete process.env.APP_NAME
    await expect(resolveLocalizedAppMetadata()).resolves.toMatchObject({ title: 'Open Mercato' })
  })

  it('uses APP_NAME as the title fallback', async () => {
    process.env.APP_NAME = 'Aya ERP'
    await expect(resolveLocalizedTitleMetadata({})).resolves.toMatchObject({ title: 'Aya ERP' })
  })
})

import { setup } from '../setup'

type ConfigServiceMock = {
  getValue: jest.Mock
  setValue: jest.Mock
}

function runSeedDefaults(configService: ConfigServiceMock | null) {
  const container = {
    resolve: (name: string) => {
      if (name !== 'moduleConfigService' || !configService) throw new Error('not registered')
      return configService
    },
  }
  return setup.seedDefaults?.({
    container: container as never,
    em: {} as never,
    tenantId: 'tenant-1',
    organizationId: 'org-1',
  })
}

describe('saudi_localization financial jurisdiction seeding', () => {
  it('sets the financial jurisdiction to SA when none is configured', async () => {
    const configService: ConfigServiceMock = {
      getValue: jest.fn().mockResolvedValue(null),
      setValue: jest.fn().mockResolvedValue(null),
    }
    await runSeedDefaults(configService)
    expect(configService.setValue).toHaveBeenCalledWith(
      'financial',
      'jurisdiction',
      'SA',
      { tenantId: 'tenant-1', organizationId: 'org-1' },
    )
  })

  it('keeps an already configured jurisdiction unchanged', async () => {
    const configService: ConfigServiceMock = {
      getValue: jest.fn().mockResolvedValue('AE'),
      setValue: jest.fn().mockResolvedValue(null),
    }
    await runSeedDefaults(configService)
    expect(configService.setValue).not.toHaveBeenCalled()
  })

  it('does nothing when the config service is absent', async () => {
    await expect(runSeedDefaults(null)).resolves.toBeUndefined()
  })
})

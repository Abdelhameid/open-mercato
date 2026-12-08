import { readRateLimitConfig } from '../config'

describe('readRateLimitConfig', () => {
  const originalEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it('defaults to enabled when no env is set', () => {
    delete process.env.RATE_LIMIT_ENABLED
    delete process.env.OM_INTEGRATION_TEST
    expect(readRateLimitConfig().enabled).toBe(true)
  })

  it('defaults to direct mode when proxy depth is not configured', () => {
    delete process.env.RATE_LIMIT_TRUST_PROXY_DEPTH

    expect(readRateLimitConfig().trustProxyDepth).toBe(0)
  })

  it.each(['-1', '1.5', 'not-a-number'])('falls back to direct mode for invalid proxy depth %s', (value) => {
    process.env.RATE_LIMIT_TRUST_PROXY_DEPTH = value

    expect(readRateLimitConfig().trustProxyDepth).toBe(0)
  })

  it('honors RATE_LIMIT_ENABLED=false', () => {
    process.env.RATE_LIMIT_ENABLED = 'false'
    delete process.env.OM_INTEGRATION_TEST
    expect(readRateLimitConfig().enabled).toBe(false)
  })

  it('forces enabled=false under OM_INTEGRATION_TEST=true even when RATE_LIMIT_ENABLED=true', () => {
    process.env.RATE_LIMIT_ENABLED = 'true'
    process.env.OM_INTEGRATION_TEST = 'true'
    expect(readRateLimitConfig().enabled).toBe(false)
  })

  it('ignores OM_INTEGRATION_TEST=false', () => {
    process.env.RATE_LIMIT_ENABLED = 'true'
    process.env.OM_INTEGRATION_TEST = 'false'
    expect(readRateLimitConfig().enabled).toBe(true)
  })

  it('refuses a redis strategy without REDIS_URL in production', () => {
    const originalNodeEnv = process.env.NODE_ENV
    const originalStrategy = process.env.RATE_LIMIT_STRATEGY
    const originalRedisUrl = process.env.REDIS_URL
    try {
      process.env.NODE_ENV = 'production'
      process.env.RATE_LIMIT_STRATEGY = 'redis'
      delete process.env.REDIS_URL
      expect(() => readRateLimitConfig()).toThrow('requires REDIS_URL in production')
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = originalNodeEnv
      if (originalStrategy === undefined) delete process.env.RATE_LIMIT_STRATEGY
      else process.env.RATE_LIMIT_STRATEGY = originalStrategy
      if (originalRedisUrl === undefined) delete process.env.REDIS_URL
      else process.env.REDIS_URL = originalRedisUrl
    }
  })
})

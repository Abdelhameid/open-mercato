/** @jest-environment node */
import { apiCall } from '@open-mercato/ui/backend/utils/apiCall'
import { loadActiveOrgUserOptions } from '../userOptions'

jest.mock('@open-mercato/ui/backend/utils/apiCall', () => ({
  apiCall: jest.fn(),
}))

const apiCallMock = apiCall as jest.MockedFunction<typeof apiCall>

describe('loadActiveOrgUserOptions', () => {
  beforeEach(() => {
    apiCallMock.mockReset()
  })

  it('searches staff users inside the active organization', async () => {
    apiCallMock.mockResolvedValue({
      ok: true,
      status: 200,
      result: { items: [{ id: 'user-1', name: 'Ahmed Ali', email: 'ahmed@example.com' }] },
      response: {} as Response,
      cacheStatus: null,
    })

    await expect(loadActiveOrgUserOptions('ahmed')).resolves.toEqual([
      { value: 'user-1', label: 'Ahmed Ali — ahmed@example.com' },
    ])

    const [requestUrl, init] = apiCallMock.mock.calls[0]
    expect(String(requestUrl)).toContain('scopeToActiveOrganization=1')
    expect(String(requestUrl)).toContain('search=ahmed')
    expect(init?.headers).toMatchObject({ 'x-om-forbidden-redirect': '0' })
  })

  it('returns an empty list when the user lookup is forbidden', async () => {
    apiCallMock.mockResolvedValue({
      ok: false,
      status: 403,
      result: null,
      response: {} as Response,
      cacheStatus: null,
    })

    await expect(loadActiveOrgUserOptions()).resolves.toEqual([])
  })
})

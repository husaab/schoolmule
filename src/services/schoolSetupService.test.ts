// Setting up a school from the inside: each call's route, method and body.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sessionExpiry', () => ({ handleUnauthorized: vi.fn(), handleAccountNotVerified: vi.fn(), handleSchoolSuspended: vi.fn() }))
vi.mock('./clientErrors', () => ({ reportClientEvent: vi.fn() }))

import {
  dismissSetup, getSchoolSetup, getSignupQr, markSignupShared, removeSchoolLogo, reopenSetup, uploadSchoolLogo,
} from './schoolSetupService'

const fetchMock = vi.fn()
const answer = (data: unknown) => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ status: 'success', data }) })
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { path: url.replace(/^.*?(?=\/school-setup)/, ''), method: init.method, body: init.body, headers: init.headers as Record<string, string> }
}

describe('schoolSetupService', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sends each call to its own route and answers what is inside', async () => {
    const calls: [() => Promise<unknown>, string, string][] = [
      [getSchoolSetup, 'GET', '/school-setup'],
      [markSignupShared, 'POST', '/school-setup/shared'],
      [dismissSetup, 'POST', '/school-setup/dismiss'],
      [reopenSetup, 'POST', '/school-setup/reopen'],
      [getSignupQr, 'GET', '/school-setup/signup-qr'],
      [removeSchoolLogo, 'DELETE', '/school-setup/logo'],
    ]
    for (const [call, method, path] of calls) {
      fetchMock.mockResolvedValue(answer({ path }))
      await call()
      expect(lastCall()).toMatchObject({ method, path })
    }
    fetchMock.mockResolvedValue(answer({ svg: '<svg/>', url: 'https://schoolmule.test/signup/maplegrove' }))
    expect(await getSignupQr()).toEqual({ svg: '<svg/>', url: 'https://schoolmule.test/signup/maplegrove' })
  })

  it('sends the logo as a file, with the session', async () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'auth_token' ? 'new-session' : null) })
    fetchMock.mockResolvedValue(answer({ logoUrl: 'https://files.test/logo.png' }))
    const file = new File(['x'], 'logo.png', { type: 'image/png' })
    expect(await uploadSchoolLogo(file)).toMatchObject({ logoUrl: 'https://files.test/logo.png' })
    expect(lastCall()).toMatchObject({ path: '/school-setup/logo', method: 'PUT', headers: { Authorization: 'Bearer new-session' } })
    expect((lastCall().body as FormData).get('logo')).toBeInstanceOf(File)
  })
})

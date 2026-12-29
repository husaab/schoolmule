// Starting a school: what each call sends and where. The code and the ticket
// travel in the body, never in an address, and a refusal never touches the
// session of whoever is signed in.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sessionEnded = vi.fn()
vi.mock('./sessionExpiry', () => ({ handleUnauthorized: sessionEnded, handleAccountNotVerified: sessionEnded }))
vi.mock('./clientErrors', () => ({ reportClientEvent: vi.fn() }))

import {
  checkLinkName, continueWithGoogle, createSchool, getSignupStatus, requestCode, uploadNewSchoolLogo, verifyCode,
} from './schoolSignupService'

const fetchMock = vi.fn()
const answer = (status: number, body: unknown) => ({ ok: status < 400, status, statusText: '', headers: new Headers(), json: async () => body })
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit]
  return { path: url.replace(/^.*?(?=\/public|\/school-setup)/, ''), method: init.method, body: init.body, headers: init.headers as Record<string, string> }
}

describe('schoolSignupService', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    sessionEnded.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sends each step to its own route, with everything in the body', async () => {
    const calls: [() => Promise<unknown>, string, unknown][] = [
      [() => requestCode({ fullName: 'Test Admin', email: 'admin@example.test', website: '' }), 'code', { fullName: 'Test Admin', email: 'admin@example.test', website: '' }],
      [() => verifyCode({ signupId: 's1', code: '000000' }), 'verify', { signupId: 's1', code: '000000' }],
      [() => continueWithGoogle({ code: 'popup' }), 'google', { code: 'popup' }],
      [() => checkLinkName({ ticket: 't1', name: 'Maple Grove Academy', linkName: 'maplegrove' }), 'check', { ticket: 't1', name: 'Maple Grove Academy', linkName: 'maplegrove' }],
      [
        () => createSchool({ ticket: 't1', schoolName: 'Maple Grove Academy', linkName: 'maplegrove', grades: ['JK'], sizeBand: '50_150', acceptTerms: true }),
        'school',
        { ticket: 't1', schoolName: 'Maple Grove Academy', linkName: 'maplegrove', grades: ['JK'], sizeBand: '50_150', acceptTerms: true },
      ],
    ]
    for (const [call, route, body] of calls) {
      fetchMock.mockResolvedValue(answer(200, { status: 'success', data: { route } }))
      expect(await call()).toEqual({ route })
      expect(lastCall()).toMatchObject({ path: `/public/school-signup/${route}`, method: 'POST' })
      expect(JSON.parse(lastCall().body as string)).toEqual(body)
    }
  })

  it('asks whether sign-up is open', async () => {
    fetchMock.mockResolvedValue(answer(200, { status: 'success', data: { open: false } }))
    expect(await getSignupStatus()).toEqual({ open: false })
    expect(lastCall()).toMatchObject({ path: '/public/school-signup/status', method: 'GET' })
  })

  it('sends the logo with the session the new school just started', async () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', { getItem: (key: string) => (key === 'auth_token' ? 'new-session' : null) })
    fetchMock.mockResolvedValue(answer(200, { status: 'success', data: { logoUrl: 'https://files.test/logo.png' } }))
    const file = new File(['x'], 'logo.png', { type: 'image/png' })
    expect(await uploadNewSchoolLogo(file)).toMatchObject({ logoUrl: 'https://files.test/logo.png' })
    expect(lastCall()).toMatchObject({ path: '/school-setup/logo', method: 'PUT', headers: { Authorization: 'Bearer new-session' } })
    expect((lastCall().body as FormData).get('logo')).toBeInstanceOf(File)
  })

  it('a refusal keeps its code and data, and never ends a session', async () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', { getItem: () => 'someone-elses-session' })
    for (const status of [400, 401, 403]) {
      fetchMock.mockResolvedValue(answer(status, { status: 'failed', code: 'CODE_WRONG', message: 'No', data: { attemptsLeft: 3 } }))
      await expect(verifyCode({ signupId: 's1', code: '000000' })).rejects.toMatchObject({ status, code: 'CODE_WRONG', data: { attemptsLeft: 3 } })
    }
    expect(sessionEnded).not.toHaveBeenCalled()
  })
})

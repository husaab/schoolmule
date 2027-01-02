// What a refused request does to the session it was sent with.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const handleUnauthorized = vi.fn()
const handleAccountNotVerified = vi.fn()
const handleSchoolSuspended = vi.fn()
const handleSchoolReadOnly = vi.fn()
const handleSavedWhileReadOnly = vi.fn()
let user: Record<string, unknown> = {}
const reportClientEvent = vi.fn()
vi.mock('./sessionExpiry', () => ({ handleUnauthorized, handleAccountNotVerified, handleSchoolSuspended }))
vi.mock('./schoolReadOnly', () => ({ handleSchoolReadOnly, handleSavedWhileReadOnly }))
vi.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => ({ user }) } }))
vi.mock('./clientErrors', () => ({ reportClientEvent }))

import apiClient, { handleSessionFailure, noteReadOnly } from './apiClient'
import { aiFetch } from './aiClient'
import { apiUpload } from './apiUpload'
import { uploadBanner } from './registrationService'
import { generateStudentSummaryReport } from './reportService'
import { READ_ONLY_MESSAGE } from '@/lib/readOnly'

describe('a suspended school', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', { getItem: () => 'session-token' })
  })

  it('ends the session, and nothing else about the 403 does', async () => {
    await handleSessionFailure(403, { code: 'SCHOOL_SUSPENDED', message: 'x' }, 'session-token')
    expect(handleSchoolSuspended).toHaveBeenCalledWith('session-token')
    expect(handleUnauthorized).not.toHaveBeenCalled()
    expect(handleAccountNotVerified).not.toHaveBeenCalled()

    handleSchoolSuspended.mockReset()
    await handleSessionFailure(403, { code: 'PERMISSION_DENIED', message: 'x' }, 'session-token')
    await handleSessionFailure(500, { code: 'SCHOOL_SUSPENDED', message: 'x' }, 'session-token')
    expect(handleSchoolSuspended).not.toHaveBeenCalled()
  })

  it('is expected, so a signed-in request doesn’t report it; a refused sign-in leaves any session alone', async () => {
    const refused = { ok: false, status: 403, statusText: '', headers: new Headers(), json: async () => ({ code: 'SCHOOL_SUSPENDED', message: "This school's account is paused." }) }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(refused))
    await expect(apiClient('/students')).rejects.toMatchObject({ code: 'SCHOOL_SUSPENDED' })
    expect(handleSchoolSuspended).toHaveBeenCalledTimes(1)
    expect(reportClientEvent).not.toHaveBeenCalled()

    await expect(apiClient('/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({ message: "This school's account is paused." })
    expect(handleSchoolSuspended).toHaveBeenCalledTimes(1)
  })
})

describe('a read-only school', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', { getItem: () => 'session-token' })
  })

  it('refuses the save, keeps the session, and is nothing to report', async () => {
    const message = "Your school's plan has ended, so SchoolMule is read-only. An administrator can choose a plan to carry on."
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ code: 'SCHOOL_READ_ONLY', message }), { status: 402 })))
    await expect(apiClient('/students', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 402, code: 'SCHOOL_READ_ONLY', message: READ_ONLY_MESSAGE })
    // An upload says the same, and so do the requests made with a plain fetch.
    await expect(apiUpload('/school-setup/logo', new FormData())).rejects.toMatchObject({ status: 402, code: 'SCHOOL_READ_ONLY', message: READ_ONLY_MESSAGE })
    await expect(generateStudentSummaryReport('s1', 'c1')).rejects.toThrow(READ_ONLY_MESSAGE)
    await expect(uploadBanner('f1', new File(['x'], 'x.png'))).rejects.toThrow(READ_ONLY_MESSAGE)
    expect(handleSchoolReadOnly).toHaveBeenCalledWith('session-token')
    for (const signsOut of [handleUnauthorized, handleAccountNotVerified, handleSchoolSuspended]) expect(signsOut).not.toHaveBeenCalled()
    expect(reportClientEvent).not.toHaveBeenCalled()
  })

  it('is noticed on a plain fetch too, which can still read its answer', async () => {
    const refused = new Response(JSON.stringify({ code: 'SCHOOL_READ_ONLY', message: 'x' }), { status: 402 })
    await noteReadOnly(refused, 'session-token')
    expect(handleSchoolReadOnly).toHaveBeenCalledWith('session-token')
    expect(await refused.json()).toMatchObject({ message: 'x' })

    handleSchoolReadOnly.mockReset()
    for (const status of [200, 401, 403, 500]) await noteReadOnly(new Response('{"code":"SCHOOL_READ_ONLY"}', { status }), 'session-token')
    await noteReadOnly(new Response('not json', { status: 402 }), 'session-token')
    expect(handleSchoolReadOnly).not.toHaveBeenCalled()
    expect(handleUnauthorized).not.toHaveBeenCalled()
  })

  it('asking an AI there is a limit, not a save: the server’s sentence, and none of the above', async () => {
    const message = "AI features aren't available at your school right now."
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ code: 'AI_LIMIT_SCHOOL_PAUSED', message }), { status: 429 })))
    await expect(apiClient('/certificate-templates/suggest', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 429, code: 'AI_LIMIT_SCHOOL_PAUSED', message })
    const res = await aiFetch('/api/ai/generate-comment', {})
    expect(await res.json()).toMatchObject({ message })
    expect(handleSchoolReadOnly).not.toHaveBeenCalled()
    for (const signsOut of [handleUnauthorized, handleAccountNotVerified, handleSchoolSuspended]) expect(signsOut).not.toHaveBeenCalled()
    // Expected at such a school, so nothing to report.
    expect(reportClientEvent).not.toHaveBeenCalled()
  })

  it('a save that goes through while the session says read-only has it read again; nothing else does', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('{}', { status: 200 })))
    const save = async () => {
      await apiClient('/students', { method: 'POST', body: {} })
      await apiUpload('/school-setup/logo', new FormData())
      await vi.dynamicImportSettled()
    }
    user = { schoolBilling: { state: 'read_only' } }
    await apiClient('/students')
    await vi.dynamicImportSettled()
    expect(handleSavedWhileReadOnly).not.toHaveBeenCalled()
    await save()
    expect(handleSavedWhileReadOnly).toHaveBeenCalledTimes(2)

    // A school that pays, one on its trial, and every school from before plans.
    handleSavedWhileReadOnly.mockReset()
    for (const schoolBilling of [{ state: 'active' }, { state: 'trial' }, null, undefined]) {
      user = { schoolBilling }
      await save()
    }
    expect(handleSavedWhileReadOnly).not.toHaveBeenCalled()
  })

  it('asked too soon: the failure says how long to wait', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ status: 'failed', code: 'TOO_MANY_TRIES', message: 'Wait a few seconds and try again.', retryAfterSeconds: 6 }), { status: 429 })))
    await expect(apiClient('/billing/refresh', { method: 'POST', expected: [429] })).rejects.toMatchObject({ status: 429, code: 'TOO_MANY_TRIES', data: { retryAfterSeconds: 6 } })
  })

  it('the amount changed: the failure has the new one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ status: 'failed', code: 'PRICE_CHANGED', message: 'x', preview: { dueTodayCents: 5 } }), { status: 409 })))
    await expect(apiClient('/billing/change-plan', { method: 'POST', body: {}, expected: [409] })).rejects.toMatchObject({ code: 'PRICE_CHANGED', data: { preview: { dueTodayCents: 5 } } })
  })

  it('a refused card isn’t a read-only school', async () => {
    handleSchoolReadOnly.mockReset()
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ status: 'failed', code: 'CARD_DECLINED', message: 'The card was declined.' }), { status: 402 })))
    await expect(apiClient('/billing/pay-now', { method: 'POST', expected: [402] })).rejects.toMatchObject({ status: 402, code: 'CARD_DECLINED', message: 'The card was declined.' })
    await vi.dynamicImportSettled()
    expect(handleSchoolReadOnly).not.toHaveBeenCalled()
  })

  it('is not any other 402', async () => {
    await handleSessionFailure(402, { code: 'CARD_DECLINED', message: 'x' }, 'session-token')
    await handleSessionFailure(403, { code: 'SCHOOL_READ_ONLY', message: 'x' }, 'session-token')
    expect(handleSchoolReadOnly).not.toHaveBeenCalled()
  })
})

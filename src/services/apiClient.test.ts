// What a refused request does to the session it was sent with.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const handleUnauthorized = vi.fn()
const handleAccountNotVerified = vi.fn()
const handleSchoolSuspended = vi.fn()
const reportClientEvent = vi.fn()
vi.mock('./sessionExpiry', () => ({ handleUnauthorized, handleAccountNotVerified, handleSchoolSuspended }))
vi.mock('./clientErrors', () => ({ reportClientEvent }))

import apiClient, { handleSessionFailure } from './apiClient'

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

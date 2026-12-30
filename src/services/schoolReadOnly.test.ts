// What a 402 SCHOOL_READ_ONLY does: says so once, keeps the person signed in,
// and has the line above the page appear.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { READ_ONLY_MESSAGE } from '@/lib/readOnly'

const showNotification = vi.fn()
const refreshSession = vi.fn()
let user: Record<string, unknown> = {}
vi.mock('./sessionSync', () => ({ refreshSession: () => refreshSession() }))
vi.mock('@/store/useNotificationStore', () => ({ useNotificationStore: { getState: () => ({ showNotification }) } }))
vi.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => ({ user }) } }))

const { handleSavedWhileReadOnly, handleSchoolReadOnly, resetSchoolReadOnly } = await import('./schoolReadOnly')

let token: string | null
beforeEach(() => {
  vi.clearAllMocks()
  resetSchoolReadOnly()
  refreshSession.mockResolvedValue(undefined)
  token = 'session-token'
  user = { id: 'u1', schoolBilling: { state: 'grace', daysLeft: 0, until: null } }
  vi.stubGlobal('localStorage', { getItem: () => token, removeItem: () => { token = null } })
})

describe('handleSchoolReadOnly', () => {
  it('says so and reads the session again; nobody is signed out', async () => {
    await handleSchoolReadOnly('session-token', 1_000)
    expect(showNotification).toHaveBeenCalledWith(READ_ONLY_MESSAGE, 'info')
    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(token).toBe('session-token')
  })

  it('once for a page of saves that are all refused', async () => {
    await Promise.all([1_000, 1_200, 5_000].map((at) => handleSchoolReadOnly('session-token', at)))
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(refreshSession).toHaveBeenCalledTimes(1)
    await handleSchoolReadOnly('session-token', 20_000)
    expect(refreshSession).toHaveBeenCalledTimes(2)
  })

  it('stays quiet once the line above the page says it', async () => {
    user = { id: 'u1', schoolBilling: { state: 'read_only', daysLeft: null, until: null } }
    await handleSchoolReadOnly('session-token', 1_000)
    expect(showNotification).not.toHaveBeenCalled()
    // Still asked: the school may have a plan by now.
    expect(refreshSession).toHaveBeenCalledTimes(1)
  })

  it('a save that goes through reads the session again, once for a page of them', async () => {
    await Promise.all([1_000, 1_100, 9_000].map((at) => handleSavedWhileReadOnly(at)))
    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(showNotification).not.toHaveBeenCalled()
    await handleSavedWhileReadOnly(12_000)
    expect(refreshSession).toHaveBeenCalledTimes(2)
  })

  it('a refusal and a save that land together share one look at the session', async () => {
    let done = () => {}
    refreshSession.mockImplementation(() => new Promise<void>((resolve) => { done = resolve }))
    const both = [handleSchoolReadOnly('session-token', 1_000), handleSavedWhileReadOnly(1_010)]
    expect(refreshSession).toHaveBeenCalledTimes(1)
    done()
    await Promise.all(both)
    // Answered: the next save looks again.
    const later = handleSavedWhileReadOnly(12_000)
    expect(refreshSession).toHaveBeenCalledTimes(2)
    done()
    await later
  })

  it('leaves another session alone', async () => {
    token = 'someone-else'
    await handleSchoolReadOnly('session-token', 1_000)
    expect(showNotification).not.toHaveBeenCalled()
    expect(refreshSession).not.toHaveBeenCalled()
  })

})

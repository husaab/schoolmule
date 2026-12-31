// Where someone goes when their session dies, and when they stay.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const clearUser = vi.fn()
const clearYears = vi.fn()
const clearChildren = vi.fn()
const showNotification = vi.fn()
const store = (state: object) => ({ getState: () => state })
vi.mock('@/store/useUserStore', () => ({ useUserStore: store({ clearUser, user: {} }) }))
vi.mock('@/store/useSchoolYearStore', () => ({ useSchoolYearStore: store({ clearYears }) }))
vi.mock('@/store/useSelectedChildStore', () => ({ useSelectedChildStore: store({ clearChildren }) }))
vi.mock('@/store/useNotificationStore', () => ({ useNotificationStore: store({ showNotification }) }))
vi.mock('@/store/useImpersonationStore', () => ({ useImpersonationStore: store({ session: null }) }))

const { handleSchoolSuspended, handleUnauthorized } = await import('./sessionExpiry')

let stored: Record<string, string>
let location: { pathname: string; href: string }
const at = (pathname: string) => {
  location = { pathname, href: pathname }
  vi.stubGlobal('window', { location })
}

describe('a dead session', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    stored = { auth_token: 'old-session' }
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored[key] ?? null,
      removeItem: (key: string) => { delete stored[key] },
    })
  })

  it('signs out and goes to the front page, saying why', async () => {
    at('/students')
    await handleUnauthorized('old-session')
    expect(stored.auth_token).toBeUndefined()
    expect(clearUser).toHaveBeenCalled()
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(location.href).toBe('/')
  })

  it('signs out but leaves someone on the password link they just opened', async () => {
    at('/reset-password')
    await handleUnauthorized('old-session')
    expect(stored.auth_token).toBeUndefined()
    expect(clearUser).toHaveBeenCalled()
    expect(location.href).toBe('/reset-password')
    expect(showNotification).not.toHaveBeenCalled()
  })

  it('does nothing when another session has already replaced it', async () => {
    at('/reset-password')
    stored.auth_token = 'new-session'
    await handleUnauthorized('old-session')
    expect(stored.auth_token).toBe('new-session')
    expect(clearUser).not.toHaveBeenCalled()
  })

  it('a paused school goes to sign in, from any page', async () => {
    for (const page of ['/students', '/reset-password']) {
      at(page)
      stored.auth_token = 'old-session'
      await handleSchoolSuspended('old-session')
      expect(location.href, page).toBe('/login?notice=suspended')
    }
  })
})

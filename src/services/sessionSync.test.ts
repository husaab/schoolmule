import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SchoolBilling } from './types/billing'
import type { SessionHighSchool } from './types/highSchool'
import type { SchoolYear } from './types/schoolYear'

// startSession is what every fresh sign-in (password, Google, signup) runs,
// so the three can never store a session differently.

const setToken = vi.fn()
const validateSession = vi.fn()
const setUser = vi.fn()
const setYears = vi.fn()
const selectYear = vi.fn()

let storedToken: string | null = null
let storedUser: Record<string, unknown> = {}
let previewing = false

vi.mock('./authService', () => ({
  getToken: () => storedToken,
  setToken: (...args: unknown[]) => setToken(...args),
  removeToken: vi.fn(),
  validateSession: () => validateSession(),
}))
vi.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => ({ setUser, user: storedUser }) } }))
vi.mock('@/store/useSchoolYearStore', () => ({ useSchoolYearStore: { getState: () => ({ setYears, selectYear }) } }))
vi.mock('@/store/useSelectedChildStore', () => ({ useSelectedChildStore: { getState: () => ({}) } }))
vi.mock('@/store/useImpersonationStore', () => ({ useImpersonationStore: { getState: () => ({ session: previewing ? { adminToken: 'admin' } : null }) } }))

const { startSession, refreshAccessFlags, refreshSession } = await import('./sessionSync')

const year: SchoolYear = { schoolYearId: 'year-1', school: 'TEST', label: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', isActive: true }

// The school's name, logo, link and trial, and whether they have a password, ride on every session payload.
const extras = {
  schoolName: 'Test School',
  schoolLogoUrl: 'https://cdn.test/school-assets/TEST/brand/logo.webp?v=1',
  hasPassword: false,
  schoolSlug: 'test',
  schoolTrialEndsAt: '2027-01-28T15:00:00.000Z',
  schoolSetupOpen: true,
  schoolReportWording: 'neutral' as const,
  schoolBilling: { state: 'trial', daysLeft: 5, until: '2027-01-28T15:00:00.000Z' } as SchoolBilling | null,
  highSchool: { topGrade: '12', credits: false } as SessionHighSchool | null,
}

const signIn = {
  userId: 'user-1',
  username: 'Demo Parent',
  fullName: 'Demo Parent',
  email: 'parent.demo@example.test',
  school: 'TEST',
  role: 'TEACHER',
  baseRole: 'TEACHER',
  roles: ['TEACHER', 'PARENT'],
  isVerified: true,
  isVerifiedSchool: false,
  isPlatformOwner: false,
  createdAt: '2026-10-15T00:00:00.000Z',
  lastModifiedAt: '2026-10-15T00:00:00.000Z',
  activeTerm: 'Term 1',
  ...extras,
  token: 'session-token',
  activeSchoolYear: { schoolYearId: 'year-1', label: '2026-2027' },
  schoolYears: [year],
}

describe('startSession', () => {
  beforeEach(() => {
    setToken.mockReset()
    setUser.mockReset()
    setYears.mockReset()
    selectYear.mockReset()
  })

  it('stores the token, the user and the school years, and returns the user for routing', () => {
    const user = startSession(signIn)

    expect(setToken).toHaveBeenCalledWith('session-token')
    expect(user).toEqual({
      id: 'user-1',
      username: 'Demo Parent',
      email: 'parent.demo@example.test',
      school: 'TEST',
      role: 'TEACHER',
      baseRole: 'TEACHER',
      roles: ['TEACHER', 'PARENT'],
      isVerifiedEmail: true,
      isVerifiedSchool: false,
      activeTerm: 'Term 1',
      isPlatformOwner: false,
      fullName: 'Demo Parent',
      avatar: null,
      photoUrl: null,
      ...extras,
    })
    expect(setUser).toHaveBeenCalledWith(user)
    expect(setYears).toHaveBeenCalledWith([year])
    expect(selectYear).toHaveBeenCalledWith('year-1')
  })

  it('fills the view fields a signup response leaves out and stores "no term" as null', () => {
    const user = startSession({
      ...signIn,
      role: 'PARENT',
      baseRole: undefined,
      roles: undefined,
      activeTerm: false as unknown as string,
      activeSchoolYear: null,
      schoolYears: undefined,
    })

    expect(user).toMatchObject({ role: 'PARENT', baseRole: 'PARENT', roles: ['PARENT'], activeTerm: null })
    expect(setYears).toHaveBeenCalledWith([])
    expect(selectYear).toHaveBeenCalledWith(null)
  })
})

describe('avatar and photo in the session', () => {
  beforeEach(() => {
    setToken.mockReset()
    setUser.mockReset()
    storedToken = null
    storedUser = {}
  })

  it('stores the avatar, photo and full name a sign-in carries', () => {
    const avatar = { style: 'hijab', skin: 2, bg: 5 } as const
    const user = startSession({ ...signIn, avatar, photoUrl: 'https://cdn.example.com/p.jpg' })
    expect(user).toMatchObject({ avatar, photoUrl: 'https://cdn.example.com/p.jpg', fullName: 'Demo Parent' })
  })

  it('refreshes a changed avatar or photo from /auth/me without touching the rest', () => {
    storedToken = 'session-token'
    storedUser = {
      id: 'user-1', username: 'Demo Parent', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'],
      isVerifiedEmail: true, isVerifiedSchool: false, isPlatformOwner: false,
      fullName: 'Demo Parent', avatar: null, photoUrl: null, activeTerm: 'Term 1',
    }
    const avatar = { style: 'curly', skin: 4, bg: 0 } as const
    const changed = refreshAccessFlags({ ...signIn, avatar, photoUrl: 'https://cdn.example.com/new.jpg' }, 'session-token')
    expect(changed).toBe(true)
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ avatar, photoUrl: 'https://cdn.example.com/new.jpg', activeTerm: 'Term 1' }))
  })

  it('reports no change when the avatar and photo are the same', () => {
    const avatar = { style: 'kufi', skin: 1, bg: 1 }
    storedToken = 'session-token'
    storedUser = {
      id: 'user-1', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'],
      isVerifiedEmail: true, isVerifiedSchool: false, isPlatformOwner: false,
      fullName: 'Demo Parent', avatar: { ...avatar }, photoUrl: null, ...extras,
    }
    expect(refreshAccessFlags({ ...signIn, avatar: { style: 'kufi', skin: 1, bg: 1 }, photoUrl: null }, 'session-token')).toBe(false)
    expect(setUser).not.toHaveBeenCalled()
  })
})

describe('access claims in the session (RBAC)', () => {
  const access = {
    permissions: ['users', 'forms'],
    isFullAdmin: false,
    accessRole: { id: 'role-1', name: 'Office Staff' },
    teachesClasses: false,
  }
  const current = {
    id: 'user-1', username: 'Demo Parent', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'],
    isVerifiedEmail: true, isVerifiedSchool: false, isPlatformOwner: false,
    fullName: 'Demo Parent', avatar: null, photoUrl: null, activeTerm: 'Term 1', ...extras,
  }

  beforeEach(() => {
    setToken.mockReset()
    setUser.mockReset()
    storedToken = 'session-token'
    storedUser = {}
  })

  it('stores the permissions, full-admin flag, access role and teaching flag a sign-in carries', () => {
    const user = startSession({ ...signIn, ...access })
    expect(user).toMatchObject(access)
  })

  it('leaves them undefined, never empty, when the backend sends none (read by role until /auth/me)', () => {
    const user = startSession(signIn)
    expect(user.permissions).toBeUndefined()
    expect(user.isFullAdmin).toBeUndefined()
    expect(user.accessRole).toBeUndefined()
    expect(user.teachesClasses).toBeUndefined()
  })

  it('counts a permission change from /auth/me as a change, so the menus and router re-run', () => {
    storedUser = { ...current, ...access }
    const changed = refreshAccessFlags({ ...signIn, ...access, permissions: ['users'] }, 'session-token')
    expect(changed).toBe(true)
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ permissions: ['users'], activeTerm: 'Term 1' }))
  })

  it('notices a renamed or removed access role and a full-admin flip', () => {
    storedUser = { ...current, ...access }
    expect(refreshAccessFlags({ ...signIn, ...access, accessRole: { id: 'role-1', name: 'Front office' } }, 'session-token')).toBe(true)
    expect(refreshAccessFlags({ ...signIn, ...access, accessRole: null }, 'session-token')).toBe(true)
    expect(refreshAccessFlags({ ...signIn, ...access, isFullAdmin: true }, 'session-token')).toBe(true)
  })

  it('reports no change when the same keys come back in another order', () => {
    storedUser = { ...current, ...access }
    expect(refreshAccessFlags({ ...signIn, ...access, permissions: ['forms', 'users'] }, 'session-token')).toBe(false)
    expect(setUser).not.toHaveBeenCalled()
  })

  it('the first refresh after the deploy fills a legacy session in', () => {
    storedUser = { ...current }
    expect(refreshAccessFlags({ ...signIn, ...access }, 'session-token')).toBe(true)
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining(access))
  })
})

describe("the school's name, logo and password in the session", () => {
  beforeEach(() => {
    setToken.mockReset()
    setUser.mockReset()
  })

  it('a refresh picks up a new logo and a password set elsewhere', () => {
    storedToken = 'session-token'
    storedUser = {
      id: 'user-1', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'],
      isVerifiedEmail: true, isVerifiedSchool: false, isPlatformOwner: false,
      fullName: 'Demo Parent', avatar: null, photoUrl: null, ...extras,
    }
    expect(refreshAccessFlags({ ...signIn, schoolLogoUrl: 'https://cdn.test/school-assets/TEST/brand/logo.webp?v=2', hasPassword: true }, 'session-token')).toBe(true)
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ schoolName: 'Test School', schoolLogoUrl: 'https://cdn.test/school-assets/TEST/brand/logo.webp?v=2', hasPassword: true }))
  })

  it('an older API that sends none of them keeps what the session had', () => {
    storedToken = 'session-token'
    storedUser = {
      id: 'user-1', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'],
      isVerifiedEmail: true, isVerifiedSchool: false, isPlatformOwner: false,
      fullName: 'Demo Parent', avatar: null, photoUrl: null, ...extras,
    }
    const older: Partial<typeof signIn> = { ...signIn }
    delete older.schoolName
    delete older.schoolLogoUrl
    delete older.hasPassword
    delete older.schoolSlug
    delete older.schoolTrialEndsAt
    delete older.schoolSetupOpen
    delete older.schoolReportWording
    delete older.schoolBilling
    expect(refreshAccessFlags(older as typeof signIn, 'session-token')).toBe(false)
    expect(setUser).not.toHaveBeenCalled()
  })

  it('keeps the link, the trial and the open checklist, and a refresh notices each change', () => {
    const setup = { schoolSlug: 'test', schoolTrialEndsAt: '2027-01-28T15:00:00.000Z', schoolSetupOpen: true }
    expect(startSession(signIn)).toMatchObject(setup)

    storedToken = 'session-token'
    storedUser = {
      id: 'user-1', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'],
      isVerifiedEmail: true, isVerifiedSchool: false, isPlatformOwner: false,
      fullName: 'Demo Parent', avatar: null, photoUrl: null, ...extras,
    }
    for (const change of [{ schoolSetupOpen: false }, { schoolTrialEndsAt: null }, { schoolSlug: 'test2' }, { schoolReportWording: 'islamic' as const }]) {
      setUser.mockReset()
      expect(refreshAccessFlags({ ...signIn, ...change }, 'session-token'), Object.keys(change)[0]).toBe(true)
      expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ ...setup, ...change }))
    }
  })

  it('notices the school’s plan changing state, but not the same plan sent again', () => {
    storedToken = 'session-token'
    storedUser = {
      id: 'user-1', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'],
      isVerifiedEmail: true, isVerifiedSchool: false, isPlatformOwner: false,
      fullName: 'Demo Parent', avatar: null, photoUrl: null, ...extras,
    }
    expect(refreshAccessFlags({ ...signIn, schoolBilling: { state: 'trial', daysLeft: 5, until: '2027-01-28T15:00:00.000Z' } }, 'session-token')).toBe(false)
    const changes: (SchoolBilling | null)[] = [
      { state: 'read_only', daysLeft: null, until: null },
      { state: 'trial', daysLeft: 4, until: '2027-01-28T15:00:00.000Z' },
      { state: 'trial', daysLeft: 5, until: '2027-02-28T15:00:00.000Z' },
      { state: 'trial', daysLeft: 5, until: '2027-01-28T15:00:00.000Z', ending: true },
      { state: 'trial', daysLeft: 5, until: '2027-01-28T15:00:00.000Z', firstChargeOn: '2027-01-28T15:00:00.000Z' },
      { state: 'trial', daysLeft: 5, until: '2027-01-28T15:00:00.000Z', readOnlyFrom: '2027-02-04T15:00:00.000Z' },
      { state: 'trial', daysLeft: 5, until: '2027-01-28T15:00:00.000Z', lastDay: '2027-01-28' },
      { state: 'trial', daysLeft: 5, until: '2027-01-28T15:00:00.000Z', cancelledBeforeStart: true },
      { state: 'invited', daysLeft: null, until: null, ownerSet: true },
      null,
    ]
    for (const schoolBilling of changes) {
      setUser.mockReset()
      expect(refreshAccessFlags({ ...signIn, schoolBilling }, 'session-token'), JSON.stringify(schoolBilling)).toBe(true)
      expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ schoolBilling }))
    }
  })

  it('a sign-in on an older API has no plan', () => {
    expect(startSession({ ...signIn, schoolBilling: undefined }).schoolBilling).toBeNull()
  })

  it('a sign-in on an older API has no link or trial, and no checklist', () => {
    const user = startSession({ ...signIn, schoolSlug: undefined, schoolTrialEndsAt: undefined, schoolSetupOpen: undefined })
    expect(user.schoolSlug).toBeNull()
    expect(user.schoolTrialEndsAt).toBeNull()
    expect(user.schoolSetupOpen).toBeFalsy()
  })
})

describe('refreshSession', () => {
  beforeEach(() => {
    setUser.mockReset()
    validateSession.mockReset().mockResolvedValue({ success: true, data: { ...signIn, schoolLogoUrl: null, schoolSetupOpen: false } })
    previewing = false
    storedToken = 'session-token'
    storedUser = { id: 'user-1', role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'], ...extras }
  })

  it('reads the session again and stores what changed', async () => {
    await refreshSession()
    expect(setUser).toHaveBeenCalledWith(expect.objectContaining({ schoolLogoUrl: null, schoolSetupOpen: false }))
  })

  it('leaves a preview, a signed-out browser and a failed read alone', async () => {
    previewing = true
    await refreshSession()
    previewing = false
    storedToken = null
    await refreshSession()
    expect(validateSession).not.toHaveBeenCalled()
    storedToken = 'session-token'
    validateSession.mockRejectedValue(new Error('offline'))
    await refreshSession()
    expect(setUser).not.toHaveBeenCalled()
  })
})

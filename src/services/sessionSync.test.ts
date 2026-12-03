import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SchoolYear } from './types/schoolYear'

// startSession is what every fresh sign-in (password, Google, signup) runs,
// so the three can never store a session differently.

const setToken = vi.fn()
const setUser = vi.fn()
const setYears = vi.fn()
const selectYear = vi.fn()

let storedToken: string | null = null
let storedUser: Record<string, unknown> = {}

vi.mock('./authService', () => ({
  getToken: () => storedToken,
  setToken: (...args: unknown[]) => setToken(...args),
  removeToken: vi.fn(),
}))
vi.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => ({ setUser, user: storedUser }) } }))
vi.mock('@/store/useSchoolYearStore', () => ({ useSchoolYearStore: { getState: () => ({ setYears, selectYear }) } }))
vi.mock('@/store/useSelectedChildStore', () => ({ useSelectedChildStore: { getState: () => ({}) } }))
vi.mock('@/store/useImpersonationStore', () => ({ useImpersonationStore: { getState: () => ({}) } }))

const { startSession, refreshAccessFlags } = await import('./sessionSync')

const year: SchoolYear = { schoolYearId: 'year-1', school: 'TEST', label: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', isActive: true }

// The school's name and logo and whether they have a password ride on every session payload.
const extras = { schoolName: 'Test School', schoolLogoUrl: 'https://cdn.test/school-assets/TEST/brand/logo.webp?v=1', hasPassword: false }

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
    expect(refreshAccessFlags(older as typeof signIn, 'session-token')).toBe(false)
    expect(setUser).not.toHaveBeenCalled()
  })
})

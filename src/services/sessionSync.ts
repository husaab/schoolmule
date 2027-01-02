// services/sessionSync.ts
// Copies what the server says about the session (/auth/me) into the stores.
// Shared by AuthGuard and the onboarding pages so they all read the same
// fields the same way, and so a reissued token is never dropped (the old one
// 403s once the account's claims changed).

import { getToken, setToken, removeToken, validateSession, type SessionValidationResponse } from './authService'
import type { LoginResponse, RegisterResponse } from './types/auth'
import type { SchoolBilling } from './types/billing'
import type { AvatarSpec } from './types/profile'
import { useUserStore, type User } from '@/store/useUserStore'
import { accessClaimsOf, sameAccess } from '@/lib/permissions'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useSelectedChildStore } from '@/store/useSelectedChildStore'
import { useImpersonationStore } from '@/store/useImpersonationStore'

export type SessionData = NonNullable<SessionValidationResponse['data']>

// Both helpers take the token the /auth/me request was sent with. A reply
// that arrives after the session changed (signed out, "view as" started or
// ended) is dropped whole, token included, or it would put the previous
// user's token back.
const sessionChangedSince = (sentToken: string | null) => !sentToken || getToken() !== sentToken

type SignInData = SessionData | LoginResponse['data'] | RegisterResponse['data']

type Extras = 'schoolName' | 'schoolLogoUrl' | 'hasPassword' | 'schoolSlug' | 'schoolTrialEndsAt' | 'schoolSetupOpen' | 'schoolReportWording' | 'schoolGrading' | 'schoolBilling' | 'highSchool'

// What the session says about the school and its plan, and whether the account has a
// password. A payload from an older backend lacks some or all of them: keep
// what the stored user had (or nothing; `hasPassword` stays unknown rather
// than guessed).
const sessionExtrasOf = (data: SignInData, current?: User): Pick<User, Extras> => ({
  schoolName: data.schoolName !== undefined ? data.schoolName : (current?.schoolName ?? null),
  schoolLogoUrl: data.schoolLogoUrl !== undefined ? data.schoolLogoUrl : (current?.schoolLogoUrl ?? null),
  hasPassword: data.hasPassword ?? current?.hasPassword,
  schoolSlug: data.schoolSlug !== undefined ? data.schoolSlug : (current?.schoolSlug ?? null),
  schoolTrialEndsAt: data.schoolTrialEndsAt !== undefined ? data.schoolTrialEndsAt : (current?.schoolTrialEndsAt ?? null),
  schoolSetupOpen: data.schoolSetupOpen ?? current?.schoolSetupOpen,
  schoolReportWording: data.schoolReportWording ?? current?.schoolReportWording,
  schoolGrading: data.schoolGrading ?? current?.schoolGrading,
  schoolBilling: data.schoolBilling !== undefined ? data.schoolBilling : (current?.schoolBilling ?? null),
  highSchool: data.highSchool !== undefined ? data.highSchool : (current?.highSchool ?? null),
})

// The stored user and school years for a session payload. Every response that
// opens a session (/auth/me, sign-in, signup) carries the same fields.
const storeSession = (data: SignInData): User => {
  const user: User = {
    id: data.userId,
    username: data.username,
    email: data.email,
    school: data.school,
    role: data.role,
    baseRole: ('baseRole' in data && data.baseRole) || data.role,
    roles: ('roles' in data && data.roles) || [data.role],
    isVerifiedEmail: data.isVerified,
    isVerifiedSchool: data.isVerifiedSchool,
    activeTerm: data.activeTerm || null,
    isPlatformOwner: Boolean(data.isPlatformOwner),
    fullName: data.fullName ?? null,
    avatar: data.avatar ?? null,
    photoUrl: data.photoUrl ?? null,
    ...sessionExtrasOf(data),
    ...accessClaimsOf(data),
  }
  useUserStore.getState().setUser(user)
  useSchoolYearStore.getState().setYears(data.schoolYears ?? [])
  useSchoolYearStore.getState().selectYear(data.activeSchoolYear?.schoolYearId ?? null)
  return user
}

// A full sign-in from /auth/me: user, token and school years.
export const applySession = async (data: SessionData, sentToken: string | null): Promise<boolean> => {
  if (sessionChangedSince(sentToken)) return false
  if (data.token) setToken(data.token)
  storeSession(data)
  return true
}

// A fresh sign-in (password, Google, or a new signup): its token, user and
// school years. Returns the stored user so the caller can route it
// (landingFor / homeFor).
export const startSession = (data: LoginResponse['data'] | RegisterResponse['data']): User => {
  setToken(data.token)
  return storeSession(data)
}

const sameAvatar = (a: AvatarSpec | null | undefined, b: AvatarSpec | null | undefined): boolean =>
  (a ?? null) === (b ?? null) || (!!a && !!b && a.style === b.style && a.skin === b.skin && a.bg === b.bg)

const samePlan = (a: SchoolBilling | null | undefined, b: SchoolBilling | null | undefined): boolean =>
  (a ?? null) === (b ?? null) || (!!a && !!b && a.state === b.state && a.daysLeft === b.daysLeft && a.until === b.until && (a.lastDay ?? null) === (b.lastDay ?? null) && Boolean(a.ending) === Boolean(b.ending) &&
    (a.firstChargeOn ?? null) === (b.firstChargeOn ?? null) && (a.readOnlyFrom ?? null) === (b.readOnlyFrom ?? null) &&
    Boolean(a.cancelledBeforeStart) === Boolean(b.cancelledBeforeStart) && Boolean(a.ownerSet) === Boolean(b.ownerSet))

// The server writes a grading's keys in one order, so the text is a fair test.
const sameGrading = (a: User['schoolGrading'], b: User['schoolGrading']): boolean => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

// Brings a persisted user's access flags (and avatar, photo and name) up to
// date without touching the rest of the session (e.g. the school year they
// picked). Returns true when anything changed, permissions included, so a
// role edited by an admin re-renders the menus and re-runs the router (a
// page they lost sends them home). Ignores a reply for a different user.
export const refreshAccessFlags = (data: SessionData, sentToken: string | null): boolean => {
  const current = useUserStore.getState().user
  if (sessionChangedSince(sentToken) || current.id !== data.userId) return false
  if (data.token) setToken(data.token)
  const next = {
    ...current,
    role: data.role,
    baseRole: data.baseRole ?? data.role,
    roles: data.roles ?? [data.role],
    isVerifiedEmail: data.isVerified,
    isVerifiedSchool: data.isVerifiedSchool,
    isPlatformOwner: Boolean(data.isPlatformOwner),
    fullName: data.fullName ?? current.fullName ?? null,
    avatar: data.avatar ?? null,
    photoUrl: data.photoUrl ?? null,
    ...sessionExtrasOf(data, current),
    ...accessClaimsOf(data),
  }
  const changed =
    next.role !== current.role ||
    next.baseRole !== current.baseRole ||
    next.roles.join() !== (current.roles ?? []).join() ||
    next.isVerifiedEmail !== current.isVerifiedEmail ||
    next.isVerifiedSchool !== current.isVerifiedSchool ||
    next.isPlatformOwner !== current.isPlatformOwner ||
    next.fullName !== current.fullName ||
    sameAvatar(next.avatar, current.avatar) === false ||
    next.photoUrl !== (current.photoUrl ?? null) ||
    next.schoolName !== (current.schoolName ?? null) ||
    next.schoolLogoUrl !== (current.schoolLogoUrl ?? null) ||
    next.hasPassword !== current.hasPassword ||
    next.schoolSlug !== (current.schoolSlug ?? null) ||
    next.schoolTrialEndsAt !== (current.schoolTrialEndsAt ?? null) ||
    next.schoolSetupOpen !== current.schoolSetupOpen ||
    next.schoolReportWording !== current.schoolReportWording ||
    !sameGrading(next.schoolGrading, current.schoolGrading) ||
    !samePlan(next.schoolBilling, current.schoolBilling) ||
    next.highSchool?.topGrade !== current.highSchool?.topGrade ||
    next.highSchool?.credits !== current.highSchool?.credits ||
    !sameAccess(next, current)
  if (changed) useUserStore.getState().setUser(next)
  return changed
}

// Reads the session again after this person changed something it carries (the
// school's logo, the Get started checklist). A preview keeps the claims it
// started with, as in AuthGuard; a failed read changes nothing.
export const refreshSession = async (): Promise<void> => {
  const token = getToken()
  if (!token || useImpersonationStore.getState().session) return
  try {
    const res = await validateSession()
    if (res.success && res.data) refreshAccessFlags(res.data, token)
  } catch {
    // The next /auth/me catches up.
  }
}

// Signs this browser out: token, user and every per-user store. Ends an
// admin "view as" preview too, or "Exit preview" on /login would hand the
// parked admin token back to a browser that looks signed out. Every sign-out
// path uses this so none of them can forget a piece.
export const signOutLocally = (): void => {
  removeToken()
  useUserStore.getState().clearUser()
  useSchoolYearStore.getState().clearYears()
  useSelectedChildStore.getState().clearChildren()
  useImpersonationStore.getState().clearSession()
}

// src/lib/authRouting.ts
// The one place that decides where a signed-in (or signed-out) user belongs.
// AuthGuard and the login form both ask this module, so they cannot disagree,
// and everything here is pure so the whole state space is unit-tested
// (authRouting.test.ts): every redirect must land on a page that does not
// redirect again. That property is what makes redirect loops impossible.
//
// AuthGuard wraps only src/app/(user). The website pages (WEBSITE_PATHS) sit
// outside it and ask lib/websiteVisit instead, which applies these same rules
// unless the user chose to browse the website. Public forms only meet these
// rules when a (user) page links or redirects to them.
//
// Order of precedence:
//   1. No token: only public pages; everything else goes to '/'.
//   2. Onboarding (email unverified, then school approval pending): the user
//      may only be on that step's pages. Nothing else applies until it's done.
//   3. Fully onboarded: auth/onboarding pages send you home, then role and
//      owner gates. A STUDENT may open only the student portal (/student);
//      staff and parents never open it. Staff pages follow the permission
//      rules in lib/permissions (ROUTE_RULES), the same table the sidebar
//      and the admin-panel cards read.
//
// The QR sign-in page (/qr) is open to everyone, signed in or not: a QR card
// is scanned on shared classroom devices, so the page itself swaps whatever
// session it finds for the student's.

import { parseSetParam } from '@/lib/notificationPrefs'
// A parent email's one-tap sign-in opens signed out and from any session; the page itself decides whether to sign in or go straight on.
import { EMAIL_LOGIN_PATH } from '@/lib/emailLogin'
import { canOpenPath, type AccessRoleRef } from '@/lib/permissions'

export type RouteUser = {
  id: string | null
  /** The active view. A staff member in parent view is routed as a PARENT. */
  role: string | null
  isVerifiedEmail: boolean
  isVerifiedSchool: boolean
  isPlatformOwner?: boolean
  // Dual-role claims. Present for information only: routing reads `role`.
  baseRole?: string | null
  roles?: string[]
  // Access claims (lib/permissions). Absent on a legacy session, which is
  // then read by role: ADMIN as a full admin, TEACHER as the built-in teacher.
  permissions?: string[]
  isFullAdmin?: boolean
  accessRole?: AccessRoleRef | null
  teachesClasses?: boolean
  isTeachingStaff?: boolean
  /** A new school's setup checklist is open, for this person. */
  schoolSetupOpen?: boolean
}

export type RouteState = {
  hasToken: boolean
  user: RouteUser
}

// The marketing website (src/app/(prelogin)). Privacy and Terms are not
// listed: they are reference pages anyone may read, signed in or not.
export const WEBSITE_PATHS = [
  '/',
  '/about',
  '/product',
  '/features/gradebook',
  '/features/report-cards',
  '/features/registration',
  '/pricing',
  '/contact',
  '/demo',
  '/for/school-leaders',
  '/for/teachers',
  '/for/parents',
  '/for/students',
  '/for/private-schools',
  '/for/new-schools',
  '/for/islamic-schools',
  '/for/christian-schools',
  '/for/montessori-schools',
  '/for/micro-schools',
]

// Pages a signed-out visitor may open. A signed-in user on one of these is
// sent home (they are entry points, not destinations).
const AUTH_ENTRY_PATHS = [...WEBSITE_PATHS, '/login', '/signup', '/forgot-password']

// The email link must work in any browser, signed in or not.
const VERIFY_EMAIL_PATHS = ['/verify-email', '/verify-email-token']
const SCHOOL_APPROVAL_PATHS = ['/school-approval']
const ONBOARDING_PATHS = [...VERIFY_EMAIL_PATHS, ...SCHOOL_APPROVAL_PATHS]

const PARENT_PREFIXES = ['/parent', '/settings', '/support', '/contact-us']
const STUDENT_PREFIXES = ['/student']

// A QR card's link must work signed out and from any session (shared devices).
const QR_SIGN_IN_PATH = '/qr'
// A student's invite link opens signed out and from any session: on a family
// laptop or a classroom Chromebook someone else is often signed in, and the
// page itself offers to sign them out first (never a bounce).
export const STUDENT_INVITE_PATH = '/student-invite'
// The bell screen on the tablet or computer by a school's speakers. It has its
// own pairing code and no session, so whoever is signed in there stays so.
export const BELL_SCREEN_PATH = '/bell'
// Starting a school: open signed out and from any session. Nobody is signed in
// until the school exists, and the page then moves on by itself, so a session
// that begins here must not be sent anywhere. Someone already signed in is
// told so on the page.
export const START_SCHOOL_PATH = '/start'
// An emailed password link. Someone signed in opens it too: they asked for it
// in Settings, or it is the button in a new school's welcome email, or someone
// else uses this computer. The page sends a signed-in person home when the
// address carries no link.
export const RESET_PASSWORD_PATH = '/reset-password'

// Where a new school's founder lands from /start: the setup checklist.
export const GET_STARTED_PATH = '/get-started'

const ANY_SESSION_PATHS = [STUDENT_INVITE_PATH, EMAIL_LOGIN_PATH, BELL_SCREEN_PATH, START_SCHOOL_PATH, RESET_PASSWORD_PATH]

/** Opens signed out and whoever is signed in, half-finished accounts too: the page itself decides what happens next. */
export const opensInAnySession = (path: string): boolean => ANY_SESSION_PATHS.includes(path)

/** What's New stays closed here: someone is on their way in, or on the first screen of their new school. */
export const newsWaits = (path: string): boolean => opensInAnySession(path) || path === GET_STARTED_PATH

// Known top-level app route segments (to distinguish from public form slugs).
// Every folder under src/app/(user) must be listed, or its two-segment pages
// look like /{school}/{form} and open up; authRouting.test.ts enforces that.
const KNOWN_APP_ROUTES = [
  'login', 'signup', 'about', 'product', 'features', 'pricing', 'contact', 'demo', 'guides', 'compare', 'high-school',
  'forgot-password', 'reset-password', 'dashboard', 'students', 'classes',
  'gradebook', 'attendance', 'reports', 'report-cards',
  'admin-panel', 'billing', 'settings', 'support',
  'contact-us', 'verify-email', 'verify-email-token', 'school-approval',
  'staff-attendance', 'my-attendance', 'my-schedule', 'my-meetings', 'school-schedule', 'whats-new', 'parent',
  'finance', 'messages', 'observe', 'student-views', 'analytics',
  'student', 'qr', 'student-invite', 'email-login', 'bell', 'media-library',
  'start', 'get-started', 'forbidden', 'api', '_next',
]

const segmentsOf = (path: string) => path.split('/').filter(Boolean)

// Matches '/parent' and '/parent/...', not '/parentfoo'.
const underPrefix = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

// A public registration form URL: /{schoolSlug}/{formSlug}
export const isPublicFormPath = (path: string) => {
  const segments = segmentsOf(path)
  return segments.length === 2 && !KNOWN_APP_ROUTES.includes(segments[0])
}

// Per-school signup pages are public: /signup/{schoolSlug}
export const isPublicSignupPath = (path: string) => path.startsWith('/signup/')

// Published schedule share links are public: /{schoolSlug}/schedule/{token}
export const isPublicSchedulePath = (path: string) => {
  const segments = segmentsOf(path)
  return segments.length === 3 && segments[1] === 'schedule' && !KNOWN_APP_ROUTES.includes(segments[0])
}

// A school's shop is public: /{schoolSlug}/shop and its pages (a product,
// the cart, checkout). Listed so "Sign in to order" can come back to it.
export const isPublicShopPath = (path: string) => {
  const segments = segmentsOf(path)
  return segments.length >= 2 && segments.length <= 3 && segments[1] === 'shop' && !KNOWN_APP_ROUTES.includes(segments[0])
}

// Open to everyone regardless of session.
const isOpenPath = (path: string) =>
  isPublicFormPath(path) || isPublicSignupPath(path) || isPublicSchedulePath(path) || isPublicShopPath(path)

export const isParentPath = (path: string) => PARENT_PREFIXES.some((p) => underPrefix(path, p))

export const isStudentPath = (path: string) => STUDENT_PREFIXES.some((p) => underPrefix(path, p))

// The onboarding page the user must finish first, or null when done.
// Admins are created by invite and are never held for school approval.
export const onboardingStep = (user: RouteUser): string | null => {
  if (!user.isVerifiedEmail) return '/verify-email'
  if (user.role !== 'ADMIN' && !user.isVerifiedSchool) return '/school-approval'
  return null
}

const stepPaths = (step: string) => (step === '/verify-email' ? VERIFY_EMAIL_PATHS : SCHOOL_APPROVAL_PATHS)

// Where a signed-in user lands when nothing more specific applies.
/** The home page of a role's portal: the one mapping every "where does this view land" asks (M11). */
export const roleHome = (role: string | null | undefined): string =>
  role === 'PARENT' ? '/parent/dashboard' : role === 'STUDENT' ? '/student' : '/dashboard'

export const homeFor = (user: RouteUser): string => onboardingStep(user) ?? roleHome(user.role)

// The redirect target for `path`, or null when the user may stay.
export const resolveRedirect = (path: string, state: RouteState): string | null => {
  if (!state.hasToken) {
    return AUTH_ENTRY_PATHS.includes(path) || path === '/verify-email-token' || path === QR_SIGN_IN_PATH ||
      opensInAnySession(path) || isOpenPath(path)
      ? null
      : '/'
  }

  // Token but no user yet: AuthGuard is validating the session. Stay put.
  if (!state.user.id) return null
  // Whoever is signed in, the invite page stays (it asks before signing them
  // out), and so do the others on the list (they move on by themselves).
  if (opensInAnySession(path)) return null

  const { user } = state
  const step = onboardingStep(user)
  if (step) return stepPaths(step).includes(path) ? null : step

  const home = homeFor(user)
  if (AUTH_ENTRY_PATHS.includes(path) || ONBOARDING_PATHS.includes(path)) return home
  if (isOpenPath(path)) return null
  // The QR page signs out whoever is here and signs the card's student in.
  if (path === QR_SIGN_IN_PATH) return null
  // Students live in the student portal and nowhere else.
  if (user.role === 'STUDENT') return isStudentPath(path) ? null : home
  // Staff and parents never open student pages.
  if (isStudentPath(path)) return home
  if (underPrefix(path, '/observe') && user.isPlatformOwner === false) return home
  // Permission rules. Both homes are open to everyone there, so this can only
  // ever send someone to a page they may stay on. A parent view holds no staff
  // permissions, so it also keeps parents (and admins in parent view) out.
  if (!canOpenPath(path, user)) return home
  if (user.role === 'PARENT' && !isParentPath(path)) return home
  return null
}

// True when a staff member is turned away from `path` for lack of access
// (rather than onboarding, a portal or signing in), so AuthGuard can say why.
export const isAccessDenied = (path: string, user: RouteUser): boolean =>
  Boolean(user.id) &&
  onboardingStep(user) === null &&
  (user.role === 'ADMIN' || user.role === 'TEACHER') &&
  !canOpenPath(path, user)

// Parent emails link into the parent portal: grades, a conversation, "Got it",
// "Ask the teacher about this", and the weekly email's one-click "Get it
// daily" / "Turn it off" (?set=). Opened signed out, such a link goes to
// sign-in carrying the page (?next=), so the parent lands where the email
// pointed once in. Email preferences carry only a choice sign-in knows; every
// other signed-out visitor to a guarded page still goes to '/'.
const PARENT_PREFS_PATH = '/parent/notifications'
const prefsQuery = (search: string) => {
  const set = parseSetParam(new URLSearchParams(search).get('set'))
  return set ? `?set=${set}` : ''
}
// A copied Media Library link does the same for staff, and so do "Open
// SchoolMule" in a new school's welcome email, the button in a billing email
// and "Open the incident" in the office's.
const MEDIA_LINK_PATH = '/media-library/open'
const NOTES_PATH = '/student-notes'
// lib/billing BILLING_WEB_PATH, which can't be imported: the app copies this file and leaves that one out.
const BILLING_LINK_PATH = '/billing'
export const signInDetourFor = (path: string, search: string): string | null => {
  if (!underPrefix(path, '/parent') && path !== MEDIA_LINK_PATH && path !== NOTES_PATH && path !== GET_STARTED_PATH && path !== BILLING_LINK_PATH) return null
  const query = path === PARENT_PREFS_PATH ? prefsQuery(search) : search
  const next = safeNextPath(`${path}${query}`)
  return next ? `/login?next=${encodeURIComponent(next)}` : null
}

// A same-origin path from ?next=, or null. Browsers drop tabs and newlines
// from a URL and read '\' as '/', so '/\t/evil.com' is really '//evil.com':
// refuse those characters outright, then let the URL parser have the last
// word on whether the path stays on this site.
// The path is returned normalised, so what is checked is what is navigated to.
const SAFE_ORIGIN = 'https://same.origin'
export const safeNextPath = (next: string | null | undefined): string | null => {
  if (!next || !next.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(next)) return null
  try {
    const url = new URL(next, SAFE_ORIGIN)
    // Normalising can still produce '//host' (e.g. '/..//evil.com').
    if (url.origin !== SAFE_ORIGIN || url.pathname.startsWith('//')) return null
    return url.pathname + url.search + url.hash
  } catch {
    return null
  }
}

// Where to go right after signing in: ?next= when the user may open it,
// otherwise home. The login form and AuthGuard both use this, so the two
// navigations they fire after sign-in always agree.
export const landingFor = (user: RouteUser, next?: string | null): string => {
  const home = homeFor(user)
  const target = safeNextPath(next)
  if (!target) return home
  const pathname = target.split(/[?#]/)[0]
  // Once the checklist is hidden, or for a school without one, there is nothing to land on.
  if (pathname === GET_STARTED_PATH && !user.schoolSetupOpen) return home
  return resolveRedirect(pathname, { hasToken: true, user }) === null ? target : home
}

// Last line of defence: if a future rule ever fights another, AuthGuard stops
// redirecting after `max` hops inside `windowMs` instead of reloading forever.
export const createLoopDetector = ({ max = 6, windowMs = 5000 } = {}) => {
  let hops: { at: number; from: string; to: string }[] = []
  return {
    // Records a redirect; true means the loop limit was hit.
    record(from: string, to: string, at = Date.now()): boolean {
      hops = [...hops.filter((h) => at - h.at < windowMs), { at, from, to }]
      return hops.length > max
    },
    trail(): string {
      return hops.map((h) => `${h.from} -> ${h.to}`).join(', ')
    },
    reset() {
      hops = []
    },
  }
}

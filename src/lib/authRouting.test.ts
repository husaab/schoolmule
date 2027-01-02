import { describe, it, expect } from 'vitest'
import {
  resolveRedirect,
  homeFor,
  landingFor,
  safeNextPath,
  signInDetourFor,
  createLoopDetector,
  isAccessDenied,
  isPublicFormPath,
  isPublicShopPath,
  newsWaits,
  opensInAnySession,
  type RouteState,
  type RouteUser,
} from './authRouting'
import { PERMISSIONS, can, isTeachingStaff } from './permissions'
import { isWebsiteSection } from './publicRoutes'
import { appRoutes, guardedRoutes } from '@/test/routeDiscovery'

// Every page in the app, discovered from the filesystem so a route added
// later is covered without touching this file.
const APP_ROUTES = appRoutes()
// The pages AuthGuard actually wraps (src/app/(user)/layout.tsx).
const GUARDED_ROUTES = guardedRoutes()

// Guarded pages a signed-out visitor may still open.
// /qr is the QR sign-in card's link: it must open signed out (and from any session).
const isSignedOutPage = (p: string) =>
  ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email-token', '/qr', '/student-invite', '/email-login', '/start'].includes(p) ||
  p.startsWith('/signup/')

// Follows redirects until the user settles; throws on a loop.
const settle = (start: string, state: RouteState): string => {
  let at = start
  for (let hops = 0; hops < 5; hops++) {
    const next = resolveRedirect(at.split('?')[0], state)
    if (next === null) return at
    at = next
  }
  throw new Error(`no settle from ${start}`)
}

// Shapes the filesystem can't express on its own.
const EXTRA_PATHS = [
  '/jcc/enrolment-form', '/jcc/schedule/abc123', '/signup/jcc', '/parentfoo', '/does-not-exist',
  '/student/todo', '/studentfoo', '/qr', '/student-invite',
]
const PATHS = [...new Set([...APP_ROUTES, ...EXTRA_PATHS])]

const ROLES = ['ADMIN', 'TEACHER', 'PARENT', 'STUDENT', 'STAFF', null]
const BOOLS = [true, false]
const OWNER = [true, false, undefined]

// The "Office Staff" preset (spec section 7): everything except Finance,
// Analytics and other teachers' classes.
const OFFICE_STAFF = [
  'students', 'report_cards', 'attendance.daily', 'attendance.classes', 'staff_attendance', 'users',
  'messages.all', 'announcements.school', 'school_setup', 'scheduling', 'forms', 'shop',
]

// What the session says about access (lib/permissions). Every fully
// onboarded user is tried with each of these, so every invariant below also
// holds for restricted admins, teachers with a custom role and full admins.
const ACCESS: Partial<RouteUser>[] = [
  {}, // legacy session: read by role
  { isFullAdmin: true, permissions: [...PERMISSIONS], accessRole: null, teachesClasses: false },
  { isFullAdmin: false, permissions: [], accessRole: { id: 'r0', name: 'Nothing' }, teachesClasses: false },
  { isFullAdmin: false, permissions: OFFICE_STAFF, accessRole: { id: 'r1', name: 'Office Staff' }, teachesClasses: false },
  { isFullAdmin: false, permissions: ['finance'], accessRole: { id: 'r2', name: 'Bursar' }, teachesClasses: true },
  { isFullAdmin: false, permissions: ['users'], accessRole: { id: 'r3', name: 'Registrar' }, teachesClasses: true },
  ...PERMISSIONS.map((p) => ({ isFullAdmin: false, permissions: [p], accessRole: { id: `r-${p}`, name: p }, teachesClasses: false })),
]

const users: RouteUser[] = []
for (const role of ROLES)
  for (const isVerifiedEmail of BOOLS)
    for (const isVerifiedSchool of BOOLS)
      for (const isPlatformOwner of OWNER)
        for (const access of isVerifiedEmail && isVerifiedSchool ? ACCESS : [{}])
          users.push({ id: 'u1', role, isVerifiedEmail, isVerifiedSchool, isPlatformOwner, ...access })

const anonymous: RouteUser = { id: null, role: null, isVerifiedEmail: false, isVerifiedSchool: false }

const states: RouteState[] = [
  { hasToken: false, user: anonymous },
  { hasToken: true, user: anonymous },
  ...users.flatMap((user) => [
    { hasToken: true, user },
    // Persisted user whose token is gone: AuthGuard clears the user, but the
    // first render still sees both.
    { hasToken: false, user },
  ]),
]

const signedInState = (user: RouteUser): RouteState => ({ hasToken: true, user })

const describeState = (s: RouteState) =>
  `token=${s.hasToken} id=${s.user.id} role=${s.user.role} email=${s.user.isVerifiedEmail} school=${s.user.isVerifiedSchool} owner=${s.user.isPlatformOwner}` +
  ` full=${s.user.isFullAdmin} perms=${s.user.permissions?.join('|') ?? 'legacy'} teaches=${s.user.teachesClasses}`

describe('route discovery', () => {
  it('finds the app routes', () => {
    for (const p of ['/login', '/dashboard', '/verify-email', '/verify-email-token', '/school-approval', '/parent/dashboard']) {
      expect(APP_ROUTES).toContain(p)
    }
  })
})

describe('guarded pages stay protected', () => {
  it('every guarded page sends a signed-out visitor away, except the sign-in pages', () => {
    const open = GUARDED_ROUTES.filter(
      (p) => !isSignedOutPage(p) && resolveRedirect(p, { hasToken: false, user: anonymous }) === null,
    )
    // A page here usually means its folder is missing from KNOWN_APP_ROUTES.
    expect(open).toEqual([])
  })

  it('a parent is kept out of every guarded staff page', () => {
    // Sign-up pages stay open to everyone, as before.
    const p = { id: 'p1', role: 'PARENT', isVerifiedEmail: true, isVerifiedSchool: true }
    const leaks = GUARDED_ROUTES.filter(
      (r) =>
        !r.startsWith('/signup/') &&
        r !== '/qr' &&
        r !== '/student-invite' &&
        r !== '/email-login' &&
        r !== '/start' &&
        r !== '/reset-password' &&
        !['/parent', '/settings', '/support', '/contact-us'].some((pre) => r === pre || r.startsWith(`${pre}/`)) &&
        resolveRedirect(r, { hasToken: true, user: p }) === null,
    )
    expect(leaks).toEqual([])
  })

  it('a student is kept out of every guarded page except the student portal and the pages open to any session', () => {
    const s = { id: 's1', role: 'STUDENT', isVerifiedEmail: true, isVerifiedSchool: true }
    const leaks = GUARDED_ROUTES.filter(
      (r) =>
        !r.startsWith('/signup/') &&
        r !== '/qr' &&
        r !== '/student-invite' &&
        r !== '/email-login' &&
        r !== '/start' &&
        r !== '/reset-password' &&
        !(r === '/student' || r.startsWith('/student/')) &&
        resolveRedirect(r, { hasToken: true, user: s }) === null,
    )
    expect(leaks).toEqual([])
  })

  it('staff and parents never open a student page', () => {
    for (const role of ['ADMIN', 'TEACHER', 'PARENT']) {
      const u = { id: 'x1', role, isVerifiedEmail: true, isVerifiedSchool: true }
      const open = GUARDED_ROUTES.filter(
        (r) => (r === '/student' || r.startsWith('/student/')) && resolveRedirect(r, { hasToken: true, user: u }) === null,
      )
      expect(open, role).toEqual([])
    }
  })
})

// STUDENT users live in /student and nowhere else; the QR card link (/qr)
// works signed out and from any session, because classroom devices are shared.
describe('student routing', () => {
  const student: RouteUser = { id: 's1', role: 'STUDENT', isVerifiedEmail: true, isVerifiedSchool: true }
  const teacher: RouteUser = { id: 't1', role: 'TEACHER', isVerifiedEmail: true, isVerifiedSchool: true }
  const parentUser: RouteUser = { id: 'p1', role: 'PARENT', isVerifiedEmail: true, isVerifiedSchool: true }

  it('a student lands on /student', () => {
    expect(homeFor(student)).toBe('/student')
    expect(resolveRedirect('/student', signedInState(student))).toBeNull()
  })

  it('a student on a staff, parent or admin page goes to /student', () => {
    expect(resolveRedirect('/dashboard', signedInState(student))).toBe('/student')
    expect(resolveRedirect('/parent/classes', signedInState(student))).toBe('/student')
    expect(resolveRedirect('/admin-panel', signedInState(student))).toBe('/student')
    expect(resolveRedirect('/login', signedInState(student))).toBe('/student')
  })

  it('a student may open any student page', () => {
    expect(resolveRedirect('/student/todo', signedInState(student))).toBeNull()
    expect(resolveRedirect('/student/classes/abc', signedInState(student))).toBeNull()
  })

  it('/studentfoo is not a student page', () => {
    expect(resolveRedirect('/studentfoo', signedInState(student))).toBe('/student')
  })

  it('staff and parents are sent home from student pages', () => {
    expect(resolveRedirect('/student', signedInState(teacher))).toBe('/dashboard')
    expect(resolveRedirect('/student/grades', signedInState(parentUser))).toBe('/parent/dashboard')
  })

  it('the QR sign-in page opens signed out and from any session', () => {
    expect(resolveRedirect('/qr', { hasToken: false, user: anonymous })).toBeNull()
    expect(resolveRedirect('/qr', signedInState(teacher))).toBeNull()
    expect(resolveRedirect('/qr', signedInState(parentUser))).toBeNull()
    expect(resolveRedirect('/qr', signedInState(student))).toBeNull()
  })

  it('the student invite page opens signed out and from any session, never bounced (Review Focus 2)', () => {
    const admin = { id: 'a1', role: 'ADMIN', isVerifiedEmail: true, isVerifiedSchool: true }
    const unverified = { id: 'u1', role: 'PARENT', isVerifiedEmail: false, isVerifiedSchool: false }
    expect(resolveRedirect('/student-invite', { hasToken: false, user: anonymous })).toBeNull()
    expect(resolveRedirect('/student-invite', signedInState(admin))).toBeNull()
    expect(resolveRedirect('/student-invite', signedInState(parentUser))).toBeNull()
    expect(resolveRedirect('/student-invite', signedInState(student))).toBeNull()
    expect(resolveRedirect('/student-invite', signedInState(unverified))).toBeNull()
  })

  it("the email sign-in page opens signed out and from any session; the page itself decides where to go", () => {
    const admin = { id: 'a1', role: 'ADMIN', isVerifiedEmail: true, isVerifiedSchool: true }
    expect(resolveRedirect('/email-login', { hasToken: false, user: anonymous })).toBeNull()
    expect(resolveRedirect('/email-login', signedInState(admin))).toBeNull()
    expect(resolveRedirect('/email-login', signedInState(parentUser))).toBeNull()
    expect(resolveRedirect('/email-login', signedInState(student))).toBeNull()
  })

  it('landing after sign-in keeps a student inside the portal', () => {
    expect(landingFor(student, '/student/grades')).toBe('/student/grades')
    expect(landingFor(student, '/classes')).toBe('/student')
    expect(landingFor(student)).toBe('/student')
  })
})

// A staff member who is also a parent carries roles [TEACHER|ADMIN, PARENT]
// and flips `role` between them. Routing follows the active view only; the
// base role and the list of views must never open or close a door.
describe('dual-role users route by their active view', () => {
  const staff = { id: 'd1', isVerifiedEmail: true, isVerifiedSchool: true }
  const teacherInParentView: RouteUser = { ...staff, role: 'PARENT', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'] }
  const adminInParentView: RouteUser = { ...staff, role: 'PARENT', baseRole: 'ADMIN', roles: ['ADMIN', 'PARENT'] }
  const teacherInStaffView: RouteUser = { ...staff, role: 'TEACHER', baseRole: 'TEACHER', roles: ['TEACHER', 'PARENT'] }
  const plainParent: RouteUser = { ...staff, role: 'PARENT' }
  const plainTeacher: RouteUser = { ...staff, role: 'TEACHER' }

  it('a teacher in parent view is confined exactly like a parent', () => {
    for (const p of PATHS) {
      expect(resolveRedirect(p, { hasToken: true, user: teacherInParentView })).toBe(resolveRedirect(p, { hasToken: true, user: plainParent }))
    }
    expect(homeFor(teacherInParentView)).toBe('/parent/dashboard')
  })

  it('an admin in parent view loses the admin pages until they switch back', () => {
    expect(resolveRedirect('/admin-panel/users', { hasToken: true, user: adminInParentView })).toBe('/parent/dashboard')
    expect(resolveRedirect('/finance', { hasToken: true, user: adminInParentView })).toBe('/parent/dashboard')
    expect(resolveRedirect('/parent/grades', { hasToken: true, user: adminInParentView })).toBeNull()
  })

  it('a teacher in staff view routes exactly like a plain teacher', () => {
    for (const p of PATHS) {
      expect(resolveRedirect(p, { hasToken: true, user: teacherInStaffView })).toBe(resolveRedirect(p, { hasToken: true, user: plainTeacher }))
    }
    expect(homeFor(teacherInStaffView)).toBe('/dashboard')
  })

  it('landing after sign-in honours ?next= within the active view only', () => {
    expect(landingFor(teacherInParentView, '/gradebook')).toBe('/parent/dashboard')
    expect(landingFor(teacherInParentView, '/parent/grades')).toBe('/parent/grades')
    expect(landingFor(teacherInStaffView, '/gradebook')).toBe('/gradebook')
  })
})

// Redirects pages make on their own, outside AuthGuard. Each landing must
// settle without leading back to the page that sent the user there. `when`
// narrows a row to the users the page actually redirects.
const PAGE_REDIRECTS: { from: string; to: string; signedIn: boolean; roles: (string | null)[]; when?: (u: RouteUser) => boolean }[] = [
  // An admin who also teaches keeps their own schedule.
  { from: '/my-schedule', to: '/school-schedule', signedIn: true, roles: ['ADMIN'], when: (u) => !isTeachingStaff(u) },
  // The planner pages send anyone without `scheduling` home (restricted admins included).
  { from: '/admin-panel/schedule-planner', to: '/dashboard', signedIn: true, roles: ROLES, when: (u) => !can(u, 'scheduling') },
  { from: '/admin-panel/schedule-planner/x-scheduleId', to: '/dashboard', signedIn: true, roles: ROLES, when: (u) => !can(u, 'scheduling') },
  { from: '/does-not-exist', to: '/dashboard', signedIn: true, roles: ROLES },
  { from: '/does-not-exist', to: '/', signedIn: false, roles: [null] },
  { from: '/verify-email-token', to: '/login', signedIn: true, roles: ROLES },
  { from: '/verify-email-token', to: '/login', signedIn: false, roles: [null] },
  { from: '/reset-password', to: '/login?next=%2Fdashboard', signedIn: false, roles: [null] },
  // Signed in: the password is set, or the address carries no link. Both go home.
  { from: '/reset-password', to: '/dashboard', signedIn: true, roles: ROLES },
  { from: '/reset-password', to: '/login', signedIn: true, roles: ROLES },
  { from: '/signup/x-schoolSlug', to: '/signup/x-schoolSlug/parent', signedIn: false, roles: [null] },
  // Logout and delete-account: token removed, then a push to /login or /signup.
  { from: '/verify-email', to: '/login', signedIn: false, roles: [null] },
  { from: '/school-approval', to: '/signup', signedIn: false, roles: [null] },
  // A QR card sign-in lands the student in the portal; a refused card offers /login.
  { from: '/qr', to: '/student', signedIn: true, roles: ['STUDENT'] },
  { from: '/qr', to: '/login', signedIn: false, roles: [null] },
  // A new school's founder goes from the last step to Get started.
  { from: '/start', to: '/get-started', signedIn: true, roles: ['ADMIN'] },
]

describe('page-level redirects', () => {
  it('every page-level redirect settles without bouncing back', () => {
    const failures: string[] = []
    for (const r of PAGE_REDIRECTS) {
      const candidates = r.signedIn ? users.filter((u) => r.roles.includes(u.role) && (!r.when || r.when(u))) : [anonymous]
      for (const user of candidates) {
        const state = { hasToken: r.signedIn, user }
        let landed: string
        try {
          landed = settle(r.to, state)
        } catch (e) {
          failures.push(`${describeState(state)}: ${r.from} -> ${r.to}: ${(e as Error).message}`)
          continue
        }
        if (landed === r.from && resolveRedirect(r.from, state) === null) {
          failures.push(`${describeState(state)}: ${r.from} -> ${r.to} -> back to ${landed}`)
        }
      }
    }
    expect(failures).toEqual([])
  })
})

describe('resolveRedirect invariants (every state x every page)', () => {
  it('every redirect lands on a page that does not redirect again (no loops, no ping-pong)', () => {
    const failures: string[] = []
    for (const state of states) {
      for (const p of PATHS) {
        const target = resolveRedirect(p, state)
        if (target === null) continue
        const again = resolveRedirect(target, state)
        if (again !== null) failures.push(`${describeState(state)}: ${p} -> ${target} -> ${again}`)
      }
    }
    expect(failures).toEqual([])
  })

  it('never redirects to the page the user is already on', () => {
    for (const state of states) {
      for (const p of PATHS) expect(resolveRedirect(p, state), `${describeState(state)} at ${p}`).not.toBe(p)
    }
  })

  it('only redirects to pages that exist', () => {
    for (const state of states) {
      for (const p of PATHS) {
        const target = resolveRedirect(p, state)
        if (target !== null) expect(APP_ROUTES, `${describeState(state)}: ${p} -> ${target}`).toContain(target)
      }
    }
  })

  it("a signed-in user's home is always a page they may stay on", () => {
    for (const user of users) {
      const home = homeFor(user)
      expect(APP_ROUTES).toContain(home)
      expect(resolveRedirect(home, { hasToken: true, user }), describeState({ hasToken: true, user })).toBeNull()
    }
  })

  it('every page a signed-in user lands on after sign-in is one they may stay on', () => {
    for (const user of users) {
      for (const next of [null, ...PATHS]) {
        const target = landingFor(user, next)
        expect(resolveRedirect(target.split('?')[0], { hasToken: true, user }), `${describeState({ hasToken: true, user })} next=${next}`).toBeNull()
      }
    }
  })
})

const parent = (over: Partial<RouteUser> = {}): RouteUser => ({
  id: 'p1', role: 'PARENT', isVerifiedEmail: true, isVerifiedSchool: true, ...over,
})
const signedIn = (user: RouteUser): RouteState => ({ hasToken: true, user })

describe('regressions', () => {
  it('unverified parent can stay on /verify-email (the zafsheen loop)', () => {
    const s = signedIn(parent({ isVerifiedEmail: false, isVerifiedSchool: false }))
    expect(resolveRedirect('/verify-email', s)).toBeNull()
    expect(resolveRedirect('/verify-email-token', s)).toBeNull()
    expect(resolveRedirect('/parent/dashboard', s)).toBe('/verify-email')
    expect(resolveRedirect('/dashboard', s)).toBe('/verify-email')
  })

  it('parent awaiting school approval can stay on /school-approval', () => {
    const s = signedIn(parent({ isVerifiedSchool: false }))
    expect(resolveRedirect('/school-approval', s)).toBeNull()
    expect(resolveRedirect('/parent/dashboard', s)).toBe('/school-approval')
    expect(resolveRedirect('/verify-email', s)).toBe('/school-approval')
  })

  it('the email link works without a session (opened on another device)', () => {
    expect(resolveRedirect('/verify-email-token', { hasToken: false, user: anonymous })).toBeNull()
  })

  it('fully onboarded users are moved off onboarding pages', () => {
    expect(resolveRedirect('/verify-email', signedIn(parent()))).toBe('/parent/dashboard')
    expect(resolveRedirect('/school-approval', signedIn(parent()))).toBe('/parent/dashboard')
  })

  it('parents go straight home, without a /dashboard hop', () => {
    expect(resolveRedirect('/login', signedIn(parent()))).toBe('/parent/dashboard')
    expect(resolveRedirect('/dashboard', signedIn(parent()))).toBe('/parent/dashboard')
    expect(resolveRedirect('/whats-new', signedIn(parent()))).toBe('/parent/dashboard')
  })

  it('admins are never held for school approval, at login or in the guard', () => {
    const admin: RouteUser = { id: 'a1', role: 'ADMIN', isVerifiedEmail: true, isVerifiedSchool: false }
    expect(homeFor(admin)).toBe('/dashboard')
    expect(landingFor(admin)).toBe('/dashboard')
    expect(resolveRedirect('/dashboard', signedIn(admin))).toBeNull()
  })

  it('waits while the session is being validated', () => {
    expect(resolveRedirect('/dashboard', { hasToken: true, user: anonymous })).toBeNull()
  })
})

describe('landingFor / safeNextPath', () => {
  const teacher: RouteUser = { id: 't1', role: 'TEACHER', isVerifiedEmail: true, isVerifiedSchool: true }

  it('honours a next path the user may open', () => {
    expect(landingFor(teacher, '/gradebook?class=1')).toBe('/gradebook?class=1')
  })

  // "Sign in to order" on a school's shop comes back to the page it was on.
  it('comes back to a school’s shop after signing in', () => {
    expect(landingFor(parent(), '/maple-grove/shop/p-polo')).toBe('/maple-grove/shop/p-polo')
    expect(landingFor(parent(), '/maple-grove/shop/checkout')).toBe('/maple-grove/shop/checkout')
    expect(landingFor(parent(), '/maple-grove/shop')).toBe('/maple-grove/shop')
    expect(landingFor(teacher, '/maple-grove/shop/cart')).toBe('/maple-grove/shop/cart')
    expect(isPublicShopPath('/maple-grove/shop/cart')).toBe(true)
    // Only the shop's own pages, and never an app section that looks like a school.
    expect(isPublicShopPath('/maple-grove/shop/cart/extra')).toBe(false)
    expect(isPublicShopPath('/maple-grove/shopping')).toBe(false)
    expect(isPublicShopPath('/admin-panel/shop/products')).toBe(false)
    expect(landingFor(parent(), '/admin-panel/shop/products')).toBe('/parent/dashboard')
  })

  it('falls back to home when next is not allowed for the user', () => {
    expect(landingFor(teacher, '/admin-panel/users')).toBe('/dashboard')
    expect(landingFor(parent(), '/dashboard')).toBe('/parent/dashboard')
    expect(landingFor(parent({ isVerifiedEmail: false }), '/parent/dashboard')).toBe('/verify-email')
  })

  it('rejects other-origin paths', () => {
    expect(safeNextPath('//evil.com')).toBeNull()
    expect(safeNextPath('/\\evil.com')).toBeNull()
    expect(safeNextPath('https://evil.com')).toBeNull()
    expect(safeNextPath('/ok')).toBe('/ok')
  })

  // Browsers strip tabs and newlines before parsing, so each of these is
  // '//evil.com' by the time the router sees it.
  it.each(['/\t/evil.com', '/\n/evil.com', '/\r/evil.com', '/\t\\evil.com', '/\u0000/evil.com'])(
    'rejects %j, which browsers read as another origin',
    (next) => {
      expect(safeNextPath(next)).toBeNull()
      expect(landingFor(teacher, next)).toBe('/dashboard')
    },
  )

  it('keeps an encoded tab as a harmless same-site path', () => {
    // '%09' only becomes a tab if decoded twice; as written it is a path segment.
    expect(new URL(safeNextPath('/%09/evil.com')!, 'https://app.example').origin).toBe('https://app.example')
  })

  it('rejects a path that normalises to another origin', () => {
    expect(safeNextPath('/..//evil.com')).toBeNull()
    expect(safeNextPath('/a/..//evil.com')).toBeNull()
  })

  it('every next it accepts stays on this site', () => {
    const tries = ['/a', '/a?b=1#c', '/./a', '/..//evil.com', '/a/../../b', '/%2F%2Fevil.com']
    for (const next of tries) {
      const safe = safeNextPath(next)
      if (safe) {
        expect(safe.startsWith('//')).toBe(false)
        expect(new URL(safe, 'https://app.example').origin).toBe('https://app.example')
      }
    }
  })
})

describe("a parent email's portal link opened signed out", () => {
  const nextOf = (detour: string | null) => new URL(detour!, 'https://app.example').searchParams.get('next')

  it('goes to sign-in carrying the page, and sign-in lands the parent there', () => {
    expect(signInDetourFor('/parent/grades', '')).toBe('/login?next=%2Fparent%2Fgrades')
    const ask = '?tab=conversations&ask=11111111-1111-4111-8111-111111111111&askClass=22222222-2222-4222-8222-222222222222'
    const detour = signInDetourFor('/parent/messages', ask)
    expect(nextOf(detour)).toBe(`/parent/messages${ask}`)
    expect(landingFor(parent(), nextOf(detour))).toBe(`/parent/messages${ask}`)
    expect(nextOf(signInDetourFor('/parent/messages', '?tab=announcements&announcement=a1&ack=1'))).toBe('/parent/messages?tab=announcements&announcement=a1&ack=1')
  })

  it('a copied Media Library link opens after sign-in, for staff', () => {
    const detour = signInDetourFor('/media-library/open', '?folder=f1')
    expect(nextOf(detour)).toBe('/media-library/open?folder=f1')
    expect(landingFor(parent(), nextOf(detour))).not.toContain('media-library')
  })

  it('the office’s incident email opens that incident after sign-in, and nobody else’s', () => {
    const detour = signInDetourFor('/student-notes', '?note=n1')
    expect(nextOf(detour)).toBe('/student-notes?note=n1')
    const admin: RouteUser = { id: 'a1', role: 'ADMIN', isVerifiedEmail: true, isVerifiedSchool: true, isFullAdmin: true, permissions: [...PERMISSIONS], accessRole: null }
    expect(landingFor(admin, nextOf(detour))).toBe('/student-notes?note=n1')
    expect(landingFor(parent(), nextOf(detour))).not.toContain('student-notes')
  })

  it('a new school’s founder opens the welcome email’s button on another device, and signs in to Get started', () => {
    const detour = signInDetourFor('/get-started', '')
    expect(detour).toBe('/login?next=%2Fget-started')
    const next = nextOf(detour)
    const admin: RouteUser = { id: 'f1', role: 'ADMIN', isVerifiedEmail: true, isVerifiedSchool: true, isFullAdmin: true, permissions: [...PERMISSIONS], accessRole: null }
    expect(landingFor({ ...admin, schoolSetupOpen: true }, next)).toBe('/get-started')
    // The checklist is hidden, or the school never had one.
    expect(landingFor({ ...admin, schoolSetupOpen: false }, next)).toBe('/dashboard')
    expect(landingFor(admin, next)).toBe('/dashboard')
    const office = { ...admin, isFullAdmin: false, accessRole: { id: 'r', name: 'Everything' }, schoolSetupOpen: true }
    expect(landingFor(office, next)).toBe('/dashboard')
    expect(landingFor({ ...admin, role: 'TEACHER', isFullAdmin: false, schoolSetupOpen: true }, next)).toBe('/dashboard')
    expect(landingFor(parent({ schoolSetupOpen: true }), next)).toBe('/parent/dashboard')
    expect(landingFor({ ...admin, role: 'STUDENT', schoolSetupOpen: true }, next)).toBe('/student')
    // Only the page itself: nothing under it, and nothing that merely starts the same.
    expect(signInDetourFor('/get-started/x', '')).toBeNull()
    expect(signInDetourFor('/get-startedx', '')).toBeNull()
  })

  it('a billing email’s button, or a bank, opens Plan and billing: signed out, through sign-in', () => {
    const admin: RouteUser = { id: 'f1', role: 'ADMIN', isVerifiedEmail: true, isVerifiedSchool: true, isFullAdmin: true, permissions: [...PERMISSIONS], accessRole: null }
    expect(resolveRedirect('/billing', { hasToken: false, user: anonymous })).toBe('/')
    expect(signInDetourFor('/billing', '')).toBe('/login?next=%2Fbilling')
    expect(landingFor(admin, nextOf(signInDetourFor('/billing', '?done=1')))).toBe('/billing?done=1')
    // Full admins only, as the page in the Admin Panel is.
    expect(landingFor({ ...admin, isFullAdmin: false, accessRole: { id: 'r', name: 'Office' } }, '/billing')).toBe('/dashboard')
    expect(landingFor({ ...admin, role: 'TEACHER', isFullAdmin: false }, '/billing')).toBe('/dashboard')
    expect(landingFor(parent(), '/billing')).toBe('/parent/dashboard')
    // Never a school's own page, and never a school's name.
    expect(isPublicFormPath('/billing/trip')).toBe(false)
    expect(isWebsiteSection('billing')).toBe(true)
  })

  it('leaves pages outside the parent portal going to the front page', () => {
    expect(signInDetourFor('/dashboard', '?thread=t1')).toBeNull()
    expect(signInDetourFor('/settings', '')).toBeNull()
    expect(signInDetourFor('/media-library', '')).toBeNull()
    expect(signInDetourFor('/parentish', '')).toBeNull()
  })
})

describe('an email\'s ?set= link opened signed out', () => {
  const signedOut: RouteState = { hasToken: false, user: { id: null, role: null, isVerifiedEmail: false, isVerifiedSchool: false } }

  it('goes to sign-in carrying the choice, which sign-in then applies', () => {
    const detour = signInDetourFor('/parent/notifications', '?set=daily')
    expect(detour).toBe('/login?next=%2Fparent%2Fnotifications%3Fset%3Ddaily')
    expect(signInDetourFor('/parent/notifications', '?set=off')).toBe('/login?next=%2Fparent%2Fnotifications%3Fset%3Doff')
    // The detour lands on a page a signed-out visitor may open (no loop), and the next it carries is honoured by sign-in.
    expect(resolveRedirect('/login', signedOut)).toBeNull()
    const next = new URL(detour!, 'https://app.example').searchParams.get('next')
    expect(landingFor(parent(), next)).toBe('/parent/notifications?set=daily')
  })

  it('carries only the choice, not other parts of the address', () => {
    expect(signInDetourFor('/parent/notifications', '?set=daily&utm=x&next=//evil.com')).toBe(
      '/login?next=%2Fparent%2Fnotifications%3Fset%3Ddaily',
    )
  })

  it('drops a value it does not know but keeps the page, and leaves staff pages alone', () => {
    expect(signInDetourFor('/parent/notifications', '?set=weekly')).toBe('/login?next=%2Fparent%2Fnotifications')
    expect(signInDetourFor('/parent/notifications', '')).toBe('/login?next=%2Fparent%2Fnotifications')
    expect(signInDetourFor('/dashboard', '?set=off')).toBeNull()
  })

  it('never takes a student to the page after sign-in', () => {
    const student: RouteUser = { id: 's1', role: 'STUDENT', isVerifiedEmail: true, isVerifiedSchool: true }
    expect(landingFor(student, '/parent/notifications?set=daily')).toBe('/student')
  })

  it('leaves every other guarded page going to the front page when signed out', () => {
    expect(resolveRedirect('/parent/notifications', signedOut)).toBe('/')
    expect(resolveRedirect('/dashboard', signedOut)).toBe('/')
  })
})

// Staff pages follow lib/permissions (ROUTE_RULES). These pin the cases the
// spec names; the invariants above already run over every access variant.
describe('permission-aware routing', () => {
  const verified = { id: 'a1', isVerifiedEmail: true, isVerifiedSchool: true, isPlatformOwner: false }
  const legacyAdmin: RouteUser = { ...verified, role: 'ADMIN' }
  const fullAdmin: RouteUser = { ...verified, role: 'ADMIN', isFullAdmin: true, permissions: [...PERMISSIONS], accessRole: null, teachesClasses: false }
  const restricted = (permissions: string[], extra: Partial<RouteUser> = {}): RouteUser => ({
    ...verified, role: 'ADMIN', isFullAdmin: false, permissions, accessRole: { id: 'r', name: 'Custom' }, teachesClasses: false, ...extra,
  })
  const officeStaffTestUser = restricted(OFFICE_STAFF, { accessRole: { id: 'r1', name: 'Office Staff' } })
  const teacher: RouteUser = { ...verified, role: 'TEACHER', isFullAdmin: false, permissions: ['students', 'analytics', 'report_cards', 'attendance.daily', 'media'], accessRole: null, teachesClasses: true }
  const adminPages = GUARDED_ROUTES.filter((p) => p === '/admin-panel' || p.startsWith('/admin-panel/'))

  it('a legacy or full admin stays on every admin, finance and staff attendance page', () => {
    for (const user of [legacyAdmin, fullAdmin]) {
      for (const p of [...adminPages, '/finance/tuition', '/staff-attendance', '/admin-panel/roles']) {
        expect(resolveRedirect(p, signedInState(user)), p).toBeNull()
      }
    }
  })

  it('a restricted admin holding nothing goes home from every gated page and keeps the open ones', () => {
    const nobody = restricted([])
    for (const p of ['/admin-panel', '/admin-panel/users', '/finance/tuition', '/staff-attendance', '/classes', '/gradebook', '/students', '/analytics', '/reports']) {
      expect(resolveRedirect(p, signedInState(nobody)), p).toBe('/dashboard')
    }
    for (const p of ['/dashboard', '/messages', '/school-schedule', '/my-attendance', '/my-schedule', '/whats-new', '/settings']) {
      expect(resolveRedirect(p, signedInState(nobody)), p).toBeNull()
    }
  })

  it('the Office Staff test user gets her section 7 pages and nothing else', () => {
    for (const p of ['/admin-panel', '/admin-panel/users', '/admin-panel/student-accounts', '/admin-panel/forms/submissions', '/admin-panel/school-settings/new-year', '/admin-panel/school-settings/next-term', '/admin-panel/agendas/x-agendaId', '/staff-attendance', '/attendance/class/x-classId', '/report-cards/view', '/students']) {
      expect(resolveRedirect(p, signedInState(officeStaffTestUser)), p).toBeNull()
    }
    for (const p of ['/classes', '/classes/x-classId', '/gradebook/x-classId', '/analytics', '/finance/tuition', '/admin-panel/patch-notes', '/admin-panel/roles', '/observe']) {
      expect(resolveRedirect(p, signedInState(officeStaffTestUser)), p).toBe('/dashboard')
    }
    expect(landingFor(officeStaffTestUser, '/finance/tuition')).toBe('/dashboard')
    expect(landingFor(officeStaffTestUser, '/admin-panel/users')).toBe('/admin-panel/users')
  })

  it('a forms holder opens the forms and the overview, not the rest of the admin panel', () => {
    const forms = restricted(['forms'])
    expect(resolveRedirect('/admin-panel/forms', signedInState(forms))).toBeNull()
    expect(resolveRedirect('/admin-panel/forms/submissions/x-slug', signedInState(forms))).toBeNull()
    expect(resolveRedirect('/admin-panel', signedInState(forms))).toBeNull()
    expect(resolveRedirect('/admin-panel/users', signedInState(forms))).toBe('/dashboard')
  })

  it('a shop holder opens the shop and the overview; without it, a shop page goes home as a forms page does', () => {
    const shop = restricted(['shop'])
    for (const p of ['/admin-panel/shop/products', '/admin-panel/shop/products/x-productId', '/admin-panel/shop/stock', '/admin-panel/shop/discounts', '/admin-panel/shop/settings', '/admin-panel']) {
      expect(resolveRedirect(p, signedInState(shop)), p).toBeNull()
    }
    expect(resolveRedirect('/admin-panel/forms', signedInState(shop))).toBe('/dashboard')
    const forms = restricted(['forms'])
    expect(resolveRedirect('/admin-panel/shop/products', signedInState(forms))).toBe('/dashboard')
    expect(isAccessDenied('/admin-panel/shop/products', forms)).toBe(true)
    expect(isAccessDenied('/admin-panel/forms', shop)).toBe(true)
    expect(resolveRedirect('/admin-panel/shop/products', signedInState(teacher))).toBe('/dashboard')
  })

  it('roles and patch notes are full-admin only, even with every key', () => {
    const everything = restricted([...PERMISSIONS], { teachesClasses: true })
    expect(resolveRedirect('/admin-panel/roles', signedInState(everything))).toBe('/dashboard')
    expect(resolveRedirect('/admin-panel/patch-notes', signedInState(everything))).toBe('/dashboard')
    expect(resolveRedirect('/admin-panel/users', signedInState(everything))).toBeNull()
  })

  it('the built-in teacher routes exactly as before roles existed', () => {
    const legacyTeacher: RouteUser = { ...verified, role: 'TEACHER' }
    for (const p of PATHS) {
      expect(resolveRedirect(p, signedInState(teacher)), p).toBe(resolveRedirect(p, signedInState(legacyTeacher)))
    }
    expect(resolveRedirect('/classes', signedInState(teacher))).toBeNull()
    expect(resolveRedirect('/admin-panel', signedInState(teacher))).toBe('/dashboard')
  })

  it('a teacher with a custom role gets its keys on top of their own classes', () => {
    const bursar: RouteUser = { ...teacher, permissions: ['finance'], accessRole: { id: 'r2', name: 'Bursar' } }
    expect(resolveRedirect('/finance/tuition', signedInState(bursar))).toBeNull()
    expect(resolveRedirect('/classes', signedInState(bursar))).toBeNull()
    expect(resolveRedirect('/analytics', signedInState(bursar))).toBe('/dashboard')
  })

  it('a full admin in parent view loses every staff page until they switch back', () => {
    const inParentView: RouteUser = { ...fullAdmin, role: 'PARENT', baseRole: 'ADMIN', roles: ['ADMIN', 'PARENT'] }
    expect(resolveRedirect('/admin-panel', signedInState(inParentView))).toBe('/parent/dashboard')
    expect(resolveRedirect('/finance/tuition', signedInState(inParentView))).toBe('/parent/dashboard')
    expect(resolveRedirect('/parent/grades', signedInState(inParentView))).toBeNull()
  })

  it('says "no access" only for a permission refusal', () => {
    expect(isAccessDenied('/finance/tuition', officeStaffTestUser)).toBe(true)
    expect(isAccessDenied('/students', officeStaffTestUser)).toBe(false)
    // Onboarding and portal confinement are not access refusals.
    expect(isAccessDenied('/finance/tuition', { ...officeStaffTestUser, isVerifiedEmail: false })).toBe(false)
    expect(isAccessDenied('/admin-panel', { id: 'p1', role: 'PARENT', isVerifiedEmail: true, isVerifiedSchool: true })).toBe(false)
    expect(isAccessDenied('/admin-panel', fullAdmin)).toBe(false)
  })
})

describe('createLoopDetector', () => {
  it('trips after more than max hops inside the window', () => {
    const d = createLoopDetector({ max: 3, windowMs: 1000 })
    expect(d.record('/a', '/b', 0)).toBe(false)
    expect(d.record('/b', '/a', 10)).toBe(false)
    expect(d.record('/a', '/b', 20)).toBe(false)
    expect(d.record('/b', '/a', 30)).toBe(true)
    expect(d.trail()).toContain('/a -> /b')
  })

  it('forgets hops older than the window', () => {
    const d = createLoopDetector({ max: 2, windowMs: 100 })
    d.record('/a', '/b', 0)
    d.record('/b', '/a', 50)
    expect(d.record('/a', '/b', 200)).toBe(false)
  })
})

describe('the bell screen', () => {
  const bellUser = (over: Partial<RouteUser>): RouteUser => ({ id: 'u1', role: 'TEACHER', isVerifiedEmail: true, isVerifiedSchool: true, ...over })
  it('opens signed out and from any session, half-finished ones too', () => {
    expect(resolveRedirect('/bell', { hasToken: false, user: { id: null, role: null, isVerifiedEmail: false, isVerifiedSchool: false } })).toBeNull()
    for (const role of ['ADMIN', 'TEACHER', 'PARENT', 'STUDENT']) {
      expect(resolveRedirect('/bell', { hasToken: true, user: bellUser({ role }) }), role).toBeNull()
    }
    expect(resolveRedirect('/bell', { hasToken: true, user: bellUser({ isVerifiedSchool: false }) })).toBeNull()
  })
  it('is not a school’s form', () => {
    expect(isPublicFormPath('/bell/setup')).toBe(false)
  })
})

// "Email me a link" in Settings and the welcome email's "Choose a password"
// are opened by people who are signed in, often as someone else on that computer.
describe('a password link', () => {
  const visitor = (over: Partial<RouteUser>): RouteUser => ({ id: 'u1', role: 'TEACHER', isVerifiedEmail: true, isVerifiedSchool: true, ...over })

  it('opens signed out and from any session, half-finished ones too', () => {
    expect(resolveRedirect('/reset-password', { hasToken: false, user: anonymous })).toBeNull()
    expect(resolveRedirect('/reset-password', { hasToken: true, user: anonymous })).toBeNull()
    for (const role of ROLES) {
      expect(resolveRedirect('/reset-password', signedInState(visitor({ role }))), String(role)).toBeNull()
      expect(resolveRedirect('/reset-password', signedInState(visitor({ role, isVerifiedEmail: false, isVerifiedSchool: false }))), String(role)).toBeNull()
    }
  })

  it('once the password is set, everyone lands at home and stays there', () => {
    for (const user of users) {
      const landed = landingFor(user, null)
      expect(landed).toBe(homeFor(user))
      expect(settle(landed, signedInState(user))).toBe(landed)
      expect(settle('/login', signedInState(user))).toBe(landed)
    }
  })

  it('asking for another link is still for people who are signed out', () => {
    expect(resolveRedirect('/forgot-password', signedInState(visitor({})))).toBe('/dashboard')
    // So a signed-in person with a dead link is pointed at Settings, where there is one.
    expect(landingFor(visitor({ role: 'ADMIN' }), '/settings')).toBe('/settings')
    expect(landingFor(visitor({ role: 'PARENT' }), '/settings')).toBe('/settings')
    expect(landingFor(visitor({ role: 'STUDENT' }), '/settings')).toBe('/student')
  })

  it('is one of the pages a dead session doesn’t take anyone away from', () => {
    for (const p of ['/reset-password', '/start', '/student-invite', '/email-login', '/bell']) expect(opensInAnySession(p), p).toBe(true)
    for (const p of ['/', '/login', '/forgot-password', '/dashboard', '/settings', '/student']) expect(opensInAnySession(p), p).toBe(false)
  })
})

describe('What’s New', () => {
  it('waits while someone is on their way in or setting up their school', () => {
    for (const p of ['/start', '/get-started', '/reset-password', '/student-invite', '/email-login', '/bell']) expect(newsWaits(p), p).toBe(true)
    for (const p of ['/dashboard', '/parent/dashboard', '/students', '/settings', '/admin-panel/sign-up-page']) expect(newsWaits(p), p).toBe(false)
  })
})

describe('starting a school', () => {
  const signedOutState: RouteState = { hasToken: false, user: anonymous }
  const visitor = (over: Partial<RouteUser>): RouteUser => ({ id: 'u1', role: 'TEACHER', isVerifiedEmail: true, isVerifiedSchool: true, ...over })
  const founder: RouteUser = { id: 'f1', role: 'ADMIN', isVerifiedEmail: true, isVerifiedSchool: true, isPlatformOwner: false, isFullAdmin: true, permissions: [...PERMISSIONS], accessRole: null, teachesClasses: false }

  it('/start opens signed out and from any session, half-finished ones too (the page says who is signed in)', () => {
    expect(resolveRedirect('/start', signedOutState)).toBeNull()
    for (const role of ROLES) {
      expect(resolveRedirect('/start', signedInState(visitor({ role }))), String(role)).toBeNull()
      expect(resolveRedirect('/start', signedInState(visitor({ role, isVerifiedEmail: false, isVerifiedSchool: false }))), String(role)).toBeNull()
    }
  })

  it('the session that starts on /start stays there until the page moves on, and Get started keeps the founder', () => {
    expect(resolveRedirect('/start', signedInState(founder))).toBeNull()
    expect(resolveRedirect('/get-started', signedInState(founder))).toBeNull()
  })

  it('/get-started is for full admins', () => {
    expect(resolveRedirect('/get-started', signedOutState)).toBe('/')
    expect(resolveRedirect('/get-started', signedInState(visitor({ role: 'TEACHER' })))).toBe('/dashboard')
    expect(resolveRedirect('/get-started', signedInState(visitor({ role: 'PARENT' })))).toBe('/parent/dashboard')
    expect(resolveRedirect('/get-started', signedInState(visitor({ role: 'STUDENT' })))).toBe('/student')
    const restricted = visitor({ role: 'ADMIN', isFullAdmin: false, permissions: [...PERMISSIONS], accessRole: { id: 'r', name: 'Everything' } })
    expect(resolveRedirect('/get-started', signedInState(restricted))).toBe('/dashboard')
  })

  it('neither word is a school’s address', () => {
    for (const word of ['start', 'get-started']) {
      expect(isPublicFormPath(`/${word}/anything`), word).toBe(false)
      expect(isPublicShopPath(`/${word}/shop`), word).toBe(false)
      expect(isWebsiteSection(word), word).toBe(true)
    }
  })
})

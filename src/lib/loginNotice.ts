// Why someone was sent to sign in, e.g. /login?notice=approved. Kept apart
// from services/sessionExpiry so the login page can import it without pulling
// every store into its bundle.
export const LOGIN_NOTICE_PARAM = 'notice'
export const LOGIN_NOTICE_APPROVED = 'approved'
// A parent email's one-tap sign-in link that no longer works (lib/emailLogin).
export const LOGIN_NOTICE_LINK_EXPIRED = 'link'
// The same link, for a parent with an authenticator app (403 TWO_STEP_SIGN_IN).
export const LOGIN_NOTICE_TWO_STEP = 'two-step'
// The school's account is paused (403 SCHOOL_SUSPENDED).
export const LOGIN_NOTICE_SUSPENDED = 'suspended'
// A founder's school was made but they couldn't be signed in (409 SCHOOL_READY_SIGN_IN from /start).
export const LOGIN_NOTICE_SCHOOL_READY = 'school-ready'
// The same, for one who chose a password there.
export const LOGIN_NOTICE_SCHOOL_READY_PASSWORD = 'school-ready-password'

export interface LoginNotice {
  tone: 'good' | 'warning'
  text: string
  /** The way on, after the text. */
  link?: { href: string; label: string }
}

const NOTICES = new Map<string, LoginNotice>([
  [LOGIN_NOTICE_APPROVED, { tone: 'good', text: 'Your account has been approved. Please sign in again to continue.' }],
  [LOGIN_NOTICE_LINK_EXPIRED, { tone: 'good', text: 'That sign-in link has expired. Sign in to continue.' }],
  [LOGIN_NOTICE_TWO_STEP, { tone: 'good', text: 'Your account uses an authenticator app. Sign in with your password to continue.' }],
  [LOGIN_NOTICE_SCHOOL_READY, { tone: 'good', text: 'Your school is ready. Check your email to sign in.' }],
  [LOGIN_NOTICE_SCHOOL_READY_PASSWORD, { tone: 'good', text: 'Your school is ready. Sign in with your email and password.' }],
  [
    LOGIN_NOTICE_SUSPENDED,
    { tone: 'warning', text: "Your school's account is paused.", link: { href: '/contact', label: 'Contact SchoolMule to restore it' } },
  ],
])

/** What the login page says for a `?notice=` value, or null. */
export const loginNoticeFor = (value: string | null): LoginNotice | null => NOTICES.get(value ?? '') ?? null

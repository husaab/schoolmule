// src/lib/observeSchools.ts
// Rules for Observe → Schools that the page and the app share. codeFromName
// mirrors the backend's services/schools/schoolCode.js: the preview under the
// name field must match the code the server makes.

import type { ObserveHighSchool } from '@/services/types/highSchool'
import type { AdminInviteInput, ObserveSchool, SchoolSignupCounts, SchoolSignupState } from '@/services/types/observeSchools'

export const SCHOOL_NAME_MIN = 2
export const SCHOOL_NAME_MAX = 120
export const LOGO_MAX_BYTES = 5 * 1024 * 1024
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp']

const CODE_RE = /^[A-Z][A-Z0-9]{2,39}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** "Greenhill Islamic School" → "GREENHILLISLAMICSCHOOL". */
export function codeFromName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 40)
}

export const cleanSchoolName = (raw: string): string => raw.replace(/\s+/g, ' ').trim()

/** What is wrong with a school name, or null. */
export function schoolNameError(raw: string): string | null {
  const name = cleanSchoolName(raw)
  if (name.length < SCHOOL_NAME_MIN || name.length > SCHOOL_NAME_MAX) return "Enter the school's name (2 to 120 characters)."
  if (!CODE_RE.test(codeFromName(name))) return 'The name needs at least three letters or numbers, starting with a letter.'
  return null
}

export const blankAdmin = (): AdminInviteInput => ({ honorific: null, firstName: '', lastName: '', email: '' })

/** A row the person hasn't started (left blank) is skipped, not an error. */
export const isBlankAdmin = (a: AdminInviteInput) => !a.firstName.trim() && !a.lastName.trim() && !a.email.trim()

/** What is wrong with an admin invite row, or null. */
export function adminInviteError(a: AdminInviteInput): string | null {
  if (!a.firstName.trim() || !a.lastName.trim()) return 'Enter the first and last name.'
  if (!EMAIL_RE.test(a.email.trim())) return 'Enter a valid email address.'
  return null
}

/** The rows to send: blanks dropped, text trimmed, emails lower-cased. */
export function adminsToSend(rows: AdminInviteInput[]): AdminInviteInput[] {
  return rows.filter((a) => !isBlankAdmin(a)).map((a) => ({
    honorific: a.honorific ?? null,
    firstName: a.firstName.trim(),
    lastName: a.lastName.trim(),
    email: a.email.trim().toLowerCase(),
  }))
}

/** What is wrong with a picked logo file, or null. */
export function logoFileError(file: { type: string; size: number }): string | null {
  if (!LOGO_TYPES.includes(file.type)) return 'Choose a PNG, JPEG or WebP image.'
  if (file.size > LOGO_MAX_BYTES) return 'That image is over 5 MB.'
  return null
}

/** "2 joined · 1 invited", "No administrator yet". */
export function adminSummary(active: number, pending: number): string {
  if (!active && !pending) return 'No administrator yet'
  return [active ? `${active} joined` : null, pending ? `${pending} invited` : null].filter(Boolean).join(' · ')
}

/** What unticking "Show on the signup page" does to this kind of school. */
export const hiddenSchoolNote = (origin: ObserveSchool['origin']): string =>
  origin === 'self_serve'
    ? 'Hidden, this school can still be reached by its own link and by search.'
    : "A hidden school can't be signed up for; its administrators still invite people."

/** The answers to "How did you hear about SchoolMule?" on /start. The backend keeps the same words (services/schoolSignup/source.js). */
export const HEARD_FROM: { value: string; label: string }[] = [
  { value: 'school', label: 'Another school' },
  { value: 'search', label: 'Google or another search' },
  { value: 'ai', label: 'ChatGPT or another AI' },
  { value: 'social', label: 'Facebook, LinkedIn or Reddit' },
  { value: 'event', label: 'An association or event' },
  { value: 'letter', label: 'A letter or email from SchoolMule' },
  { value: 'other', label: 'Something else' },
]

/** Where a new school came from: their answer, then the link they followed. Null when neither is known. */
export function signupSource({ heardFrom, cameFrom }: { heardFrom?: string | null; cameFrom?: string | null }): string | null {
  const answer = HEARD_FROM.find((h) => h.value === heardFrom)?.label
  return [answer, cameFrom ? `link: ${cameFrom}` : null].filter(Boolean).join(' · ') || null
}

const SIGNUP_STATES: Record<SchoolSignupState, string> = {
  code_sent: 'Code sent',
  has_account: 'Already had an account',
  proven: 'Email proven',
  created: 'School created',
}
export const signupStateLabel = (state: SchoolSignupState): string => SIGNUP_STATES[state]

/** "Last 7 days: 12 started, 8 proved their email, 1 made a school". */
export const signupCountsLine = ({ started, proven, created }: SchoolSignupCounts): string =>
  started ? `Last 7 days: ${started} started, ${proven} proved their email, ${created} made a school` : 'Last 7 days: nobody'

/** The High school column: how far up the school goes, and where its credits stand. */
export const highSchoolCell = (high: ObserveHighSchool): { label: string; credits: string } => ({
  label: high.enabled ? `To Grade ${high.topGrade}` : 'Off',
  credits: high.creditRequestedAt ? 'Asked for credits' : high.periods.some((p) => !p.endedOn) ? 'Credits on' : 'No credits',
})

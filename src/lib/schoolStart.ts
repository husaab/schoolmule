// src/lib/schoolStart.ts
// The rules behind /start, where someone makes their own school: account,
// 6-digit code, school details. Pure, and tested in schoolStart.test.ts; the
// one thing here that touches the browser is `tabStorage`.
//
// The link name is the school's code in small letters, so its rules mirror
// the backend's (services/schoolSignup/rules.js). Which names are taken or
// reserved is the server's to say.

import { ALL_GRADES, ELEMENTARY_GRADES } from '@/lib/grades'
import { cleanSchoolName, codeFromName, HEARD_FROM, SCHOOL_NAME_MAX, SCHOOL_NAME_MIN } from '@/lib/observeSchools'
import { passwordDraftError } from '@/lib/passwordSettings'
import type { CodeSent, LinkNameCheck, SignupProof, SizeBand, TermCount } from '@/services/types/schoolSignup'

// ── Choices ────────────────────────────────────────────────────────────────

export const SIZE_BANDS: { value: SizeBand; label: string }[] = [
  { value: 'under_50', label: 'Under 50' },
  { value: '50_150', label: '50 to 150' },
  { value: '150_300', label: '151 to 300' },
  { value: 'over_300', label: 'Over 300' },
]

export const START_GRADES: readonly string[] = ALL_GRADES
/** What is ticked to begin with: a school with a high school adds its grades. */
const FIRST_GRADES: readonly string[] = ELEMENTARY_GRADES

/**
 * How a school year can be split, with the dates the school starts with: the
 * server makes the same terms (its services/schools/defaults.js), so change both.
 */
export const TERM_SPLITS: { value: TermCount; label: string; dates: string[] }[] = [
  { value: 2, label: '2 terms', dates: ['Sep 2 to Jan 31', 'Feb 1 to Jun 30'] },
  { value: 3, label: '3 terms', dates: ['Sep 2 to Dec 31', 'Jan 1 to Mar 31', 'Apr 1 to Jun 30'] },
  { value: 4, label: '4 terms', dates: ['Sep 2 to Nov 15', 'Nov 16 to Jan 31', 'Feb 1 to Apr 15', 'Apr 16 to Jun 30'] },
]

/** Most schools have two, so nobody has to answer. */
export const DEFAULT_TERM_COUNT: TermCount = 2

/** The school year a new school starts in, as the server picks it: from July on, the one that begins that September. "2026–27". */
export function startSchoolYear(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'numeric' }).formatToParts(now)
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const first = read('month') >= 7 ? read('year') : read('year') - 1
  return `${first}–${String((first + 1) % 100).padStart(2, '0')}`
}

// ── The link name ──────────────────────────────────────────────────────────

const LINK_NAME_RE = /^[a-z][a-z0-9]{2,39}$/

/** "Maple Grove Academy" → "maplegroveacademy"; '' when the name has no Latin letters or digits. */
export const defaultLinkName = (name: string): string => codeFromName(name).toLowerCase()

/** What is wrong with a link name, or null. */
export function linkNameError(value: string): string | null {
  if (LINK_NAME_RE.test(value)) return null
  if (!value) return 'Type a short name for your link, like maplegrove.'
  if (/[^a-z0-9]/.test(value)) return 'Use small letters and numbers only, with no spaces.'
  if (!/^[a-z]/.test(value)) return 'Start with a letter.'
  return value.length < 3 ? 'Use at least 3 letters or numbers.' : 'Use 40 letters or numbers at most.'
}

/** The last answer about a link name; `failed` when the server couldn't be asked. */
export type LinkNameAnswer = LinkNameCheck | {
  linkName: string
  failed: true
  /** It failed because of the school's name: another school has it. `text` is the server's sentence. */
  badName?: { name: string; text: string }
}
export type LinkNameStatus = 'invalid' | 'checking' | 'available' | 'taken' | 'reserved' | 'unknown'

export function linkNameStatus(linkName: string, answer: LinkNameAnswer | null): LinkNameStatus {
  if (linkNameError(linkName)) return 'invalid'
  if (answer?.linkName !== linkName) return 'checking'
  if ('failed' in answer) return 'unknown'
  if (answer.available) return 'available'
  return answer.reason === 'taken' ? 'taken' : 'reserved'
}

/** Why the server won't have this school name, once it has said so about this very name. */
export function refusedNameText(name: string, answer: LinkNameAnswer | null): string | null {
  const refused = answer && 'failed' in answer ? answer.badName : undefined
  return refused && refused.name === cleanSchoolName(name) ? refused.text : null
}

// ── The code ───────────────────────────────────────────────────────────────

export const CODE_LENGTH = 6
export const emptyCode = (): string[] => Array<string>(CODE_LENGTH).fill('')

/**
 * The six boxes after `input` arrives in box `index`: a typed digit, a pasted
 * code, or '' for backspace. `focus` is the box to be in next.
 */
export function nextCodeBoxes(current: string[], index: number, input: string): { boxes: string[]; focus: number } {
  const boxes = [...current]
  if (input === '') {
    const at = boxes[index] ? index : Math.max(index - 1, 0)
    boxes[at] = ''
    return { boxes, focus: at }
  }
  let digits = input.replace(/\D/g, '')
  // Something other than a digit typed into a box: nothing happens.
  if (!digits || (digits === current[index] && digits !== input)) return { boxes, focus: index }
  // Typed beside the digit already in the box: the new one takes its place.
  if (current[index] && digits.length === 2) digits = digits.replace(current[index], '')
  const start = digits.length >= CODE_LENGTH ? 0 : index
  const fill = digits.slice(0, CODE_LENGTH - start)
  for (let i = 0; i < fill.length; i++) boxes[start + i] = fill[i]
  return { boxes, focus: Math.min(start + fill.length, CODE_LENGTH - 1) }
}

// ── The steps ──────────────────────────────────────────────────────────────

export type StartStep = 'account' | 'code' | 'school'

export interface SchoolDraft {
  name: string
  /** Null while it follows the school's name. */
  linkName: string | null
  grades: string[]
  sizeBand: SizeBand | null
  termCount: TermCount
  /** One of HEARD_FROM, or '' while it isn't answered. It never has to be. */
  heardFrom: string
}

/** How they proved their email. A code makes an account that needs a password; Google's may have one. */
export type ProvenBy = 'code' | 'google'

/** What a refresh brings back. Never the password: StartFlow has it, in memory. */
export interface StartProgress {
  step: StartStep
  fullName: string
  email: string
  /** The sign-up a code was sent for. */
  signupId: string | null
  /** When another code may be sent (ms). */
  resendAt: number | null
  /** Proof of the email, for the school step. Never put it in an address. */
  ticket: string | null
  provenBy: ProvenBy | null
  school: SchoolDraft
  /** A logo was picked. A refresh keeps this but can't keep the file. */
  logoPicked: boolean
}

export const blankProgress = (): StartProgress => ({
  step: 'account',
  fullName: '',
  email: '',
  signupId: null,
  resendAt: null,
  ticket: null,
  provenBy: null,
  school: { name: '', linkName: null, grades: [...FIRST_GRADES], sizeBand: null, termCount: DEFAULT_TERM_COUNT, heardFrom: '' },
  logoPicked: false,
})

export const codeSent = (p: StartProgress, sent: CodeSent, now: number): StartProgress =>
  ({ ...p, step: 'code', signupId: sent.signupId, resendAt: now + sent.resendInSeconds * 1000, ticket: null, provenBy: null })

export const emailProven = (p: StartProgress, proof: SignupProof, provenBy: ProvenBy): StartProgress =>
  ({ ...p, step: 'school', ticket: proof.ticket, provenBy, email: proof.email, fullName: proof.fullName, signupId: null, resendAt: null })

/** A different email, or a proof that ran out: what was typed stays. */
export const backToAccount = (p: StartProgress): StartProgress =>
  ({ ...p, step: 'account', signupId: null, resendAt: null, ticket: null, provenBy: null })

// ── What a refresh brings back ─────────────────────────────────────────────

const PROGRESS_KEY = 'sm.schoolStart'
// The only fields that are ever written down, here and inside `school`.
const KEPT = [...Object.keys(blankProgress()), ...Object.keys(blankProgress().school)]

// Kept for this tab only. Private windows and blocked storage throw on touch.
function tabStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

const isStep = (v: unknown): v is StartStep => v === 'account' || v === 'code' || v === 'school'
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const textOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null)

function readProgress(raw: string | null): StartProgress | null {
  if (!raw) return null
  const saved = JSON.parse(raw) as (Partial<StartProgress> & { school?: Partial<SchoolDraft> }) | null
  if (!saved || !isStep(saved.step)) return null
  const grades = saved.school?.grades
  const progress: StartProgress = {
    step: saved.step,
    fullName: text(saved.fullName),
    email: text(saved.email),
    signupId: textOrNull(saved.signupId),
    resendAt: typeof saved.resendAt === 'number' ? saved.resendAt : null,
    ticket: textOrNull(saved.ticket),
    provenBy: saved.provenBy === 'code' || saved.provenBy === 'google' ? saved.provenBy : null,
    school: {
      name: text(saved.school?.name),
      linkName: textOrNull(saved.school?.linkName),
      grades: Array.isArray(grades) ? START_GRADES.filter((g) => grades.includes(g)) : [...FIRST_GRADES],
      sizeBand: SIZE_BANDS.find((b) => b.value === saved.school?.sizeBand)?.value ?? null,
      termCount: TERM_SPLITS.find((t) => t.value === saved.school?.termCount)?.value ?? DEFAULT_TERM_COUNT,
      heardFrom: HEARD_FROM.find((h) => h.value === saved.school?.heardFrom)?.value ?? '',
    },
    logoPicked: saved.logoPicked === true,
  }
  const missing = (progress.step === 'code' && !progress.signupId) || (progress.step === 'school' && !progress.ticket)
  return missing ? backToAccount(progress) : progress
}

export function loadProgress(): StartProgress | null {
  try {
    return readProgress(tabStorage()?.getItem(PROGRESS_KEY) ?? null)
  } catch {
    return null
  }
}

export function saveProgress(progress: StartProgress): void {
  try {
    tabStorage()?.setItem(PROGRESS_KEY, JSON.stringify(progress, KEPT))
  } catch {
    // Storage is full or blocked: the flow still works, a refresh starts over.
  }
}

export function clearProgress(): void {
  try {
    tabStorage()?.removeItem(PROGRESS_KEY)
  } catch {
    // Nothing was kept.
  }
}

// ── The forms ──────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const FULL_NAME_MAX = 100

export function accountProblems({ fullName, email }: { fullName: string; email: string }): { fullName?: string; email?: string } {
  const name = fullName.trim()
  return {
    ...(!name && { fullName: 'Enter your name.' }),
    ...(name.length > FULL_NAME_MAX && { fullName: `Use ${FULL_NAME_MAX} characters at most.` }),
    ...(!EMAIL_RE.test(email.trim()) && { email: 'Enter a valid email address.' }),
  }
}

/**
 * What is wrong with the password, by the rule and in the words of Settings;
 * null when nothing is, or none is needed. Only spaces is no password, though
 * one may have them: it is sent just as it was typed.
 */
export function startPasswordError(password: string, required: boolean): string | null {
  if (!password && !required) return null
  const newPassword = password.trim() ? password : ''
  return passwordDraftError('set', { oldPassword: '', newPassword, confirmPassword: newPassword })
}

/**
 * Whether the school step shows the password's field as it opens: when one is
 * needed and a refresh lost it, and when one that isn't needed was typed before
 * (they went back and used Google), so that nothing unseen is ever sent.
 */
export const asksForPassword = (needed: boolean, password: string): boolean => (needed ? startPasswordError(password, true) !== null : password !== '')

/**
 * Whether an account that was made from here has a password. By the way in as
 * well as by what is typed: a refresh loses the password, and nobody gets an
 * account with a code and without one.
 */
export const choseAPassword = ({ step, provenBy }: Pick<StartProgress, 'step' | 'provenBy'>, password: string): boolean =>
  step === 'code' || provenBy === 'code' || password !== ''

export type SchoolProblems = { name?: string; linkName?: string; grades?: string; sizeBand?: string; password?: string; terms?: string }

export const LINK_NAME_REFUSED = {
  taken: 'Another school already uses that link name. Choose a different one.',
  reserved: "That link name can't be used. Choose a different one.",
}

export function schoolNameProblem(raw: string): string | null {
  const { length } = cleanSchoolName(raw)
  if (length < SCHOOL_NAME_MIN) return "Enter your school's name."
  return length > SCHOOL_NAME_MAX ? `Use ${SCHOOL_NAME_MAX} characters at most.` : null
}

/** What stops the school being made. A link name still being checked doesn't: the server has the last word. */
export function schoolProblems(draft: SchoolDraft, link: LinkNameStatus, agreed: boolean): SchoolProblems {
  const name = schoolNameProblem(draft.name)
  // Without a name there is no link to speak of yet, unless one was typed.
  const linkName =
    name && draft.linkName === null ? null
    : link === 'invalid' ? linkNameError(draft.linkName ?? defaultLinkName(draft.name))
    : link === 'taken' || link === 'reserved' ? LINK_NAME_REFUSED[link]
    : null
  return {
    ...(name && { name }),
    ...(linkName && { linkName }),
    ...(!draft.grades.length && { grades: 'Pick at least one grade.' }),
    ...(!draft.sizeBand && { sizeBand: 'Pick about how many students you have.' }),
    ...(!agreed && { terms: 'Tick the box to agree before you create your school.' }),
  }
}

// ── Refusals ───────────────────────────────────────────────────────────────

// TOO_MANY, BAD_NAME, BAD_INPUT and PASSWORD_WEAK have several reasons: the
// server's own words say which, so they are left out on purpose.
const ERROR_TEXT: Record<string, string> = {
  EMAIL_FAILED: "We couldn't send the email just now. Try again in a minute.",
  CODE_WRONG: "That code isn't right. Check the email and try again.",
  CODE_EXPIRED: 'That code no longer works. Send a new one.',
  GOOGLE_FAILED: "Google sign-in didn't work. Try again, or use your email.",
  GOOGLE_UNVERIFIED: "Google hasn't confirmed that email address. Use your email instead.",
  ACCOUNT_EXISTS: 'You already have a SchoolMule account. Sign in instead.',
  SIGNUPS_CLOSED: "We're not taking new schools online right now. Book a demo and we'll set you up.",
  SIGNUPS_FULL: "We've reached today's limit for new schools. Try again tomorrow, or book a demo.",
  // The server's says more, for a page from before there was a place for one.
  PASSWORD_NEEDED: 'Choose a password for your account.',
  TICKET_EXPIRED: "It's been a while, so please confirm your email again. What you typed is still here.",
  LINK_TAKEN: LINK_NAME_REFUSED.taken,
}

/** Refusals about the password, which are said at its field. */
export const isPasswordRefusal = (code: string | null): boolean => code === 'PASSWORD_NEEDED' || code === 'PASSWORD_WEAK'

/** Beside "What you typed is still here", and at the logo field: the file is the one thing a refresh loses. */
export const LOGO_AGAIN = 'Pick your logo again.'

/** The sentence for a refusal's code, else `fallback` (the server's words). */
export const startErrorText = (code: string | null, fallback: string): string => (code && ERROR_TEXT[code]) || fallback

/** CODE_WRONG, with the tries left when the server says. */
export function wrongCodeText(attemptsLeft: unknown): string {
  if (typeof attemptsLeft !== 'number') return ERROR_TEXT.CODE_WRONG
  if (attemptsLeft <= 0) return ERROR_TEXT.CODE_EXPIRED
  return `That code isn't right. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.`
}

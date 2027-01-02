// src/lib/twoStep.ts
// Two-step sign-in: the words and rules of the code after the password, for
// the sign-in page, Settings and School Settings. The app copies this file.

import { isApiError } from '@/services/apiClient'
import type { CodeQuestion, RememberedDevice, SchoolAsks, SignInQuestion, TwoStepMethod, TwoStepStatus } from '@/services/types/twoStep'

/** What a password sign-in answered: a session, or a question. */
export const asksForCode = (data: object | null | undefined): data is { twoStep: SignInQuestion } =>
  Boolean((data as { twoStep?: SignInQuestion } | null | undefined)?.twoStep?.ticket)

// ── The code ───────────────────────────────────────────────────
export const questionText = (q: Pick<CodeQuestion, 'method' | 'email' | 'minutes'>): string =>
  q.method === 'app'
    ? 'Open your authenticator app and type the 6-digit code it shows for SchoolMule.'
    : `We emailed a 6-digit code to ${q.email}. It works for ${q.minutes} minutes.`

export const signInHeading = (method: TwoStepMethod, asking: 'code' | 'recovery' | 'over'): string =>
  asking === 'over' ? 'Sign in again' : asking === 'recovery' ? 'Use a recovery code' : method === 'app' ? 'Enter the code from your app' : 'Check your email'

export const rememberLabel = (days: number): string => `Remember this device for ${days} days`
export const REMEMBER_HINT = "Leave this off on a computer other people use."
export const LOST_PHONE = "No recovery code either? An administrator at your school can remove the app from your account."

/** The question is over (too late, or too many wrong codes): only a new one helps. */
export const questionIsOver = (err: unknown): boolean => isApiError(err) && (err.code === 'CODE_GONE' || err.code === 'CODE_LOCKED')
export const codeFailure = (err: unknown): string =>
  isApiError(err) && err.message ? err.message : "SchoolMule didn't answer. Check your connection and try again."

// ── Settings ───────────────────────────────────────────────────
export type TwoStepChange = 'email' | 'app' | 'off' | 'recovery'

export const WHAT_IT_DOES = "After your password, SchoolMule asks for a 6-digit code on a device it doesn't know. Someone who only has your password can't get in."
export const NOT_GOOGLE = 'Signing in with Google or Apple never asks for a code.'

/** Whether a password alone isn't enough for this person, by their own choice or their school's. */
export const isOn = (s: Pick<TwoStepStatus, 'method' | 'askedBySchool'>): boolean => s.method !== null || s.askedBySchool

export function statusText(s: TwoStepStatus): string {
  if (s.method === 'app') return 'On. The code comes from your authenticator app.'
  if (s.method === 'email') return `On. We email the code to ${s.email}.`
  if (s.askedBySchool) return `On, because your school asks for it. We email the code to ${s.email}.`
  return WHAT_IT_DOES
}
/** Only for somebody with an app. `few` is said in amber. */
export function recoveryText(left: number): { text: string; few: boolean } {
  if (left === 0) return { text: 'You have no recovery codes left. Make new ones, in case you lose your phone.', few: true }
  return { text: `${left} recovery ${left === 1 ? 'code' : 'codes'} left, for when you don't have your phone.`, few: left <= 2 }
}

/** The changes a person can make from where they are, the one to put forward first. */
export function changesFor(s: TwoStepStatus): { change: TwoStepChange; label: string }[] {
  const out: { change: TwoStepChange; label: string }[] = []
  if (!isOn(s)) out.push({ change: 'email', label: 'Turn on with emailed codes' })
  if (s.method !== 'app' && s.appAvailable) out.push({ change: 'app', label: 'Use an authenticator app' })
  if (s.method === 'app') out.push({ change: 'recovery', label: 'Make new recovery codes' }, { change: 'email', label: 'Use emailed codes instead' })
  if (s.method !== null && !s.askedBySchool) out.push({ change: 'off', label: 'Turn off' })
  return out
}

export const changeTitle = (change: TwoStepChange, s: TwoStepStatus): string =>
  ({
    email: s.method === 'app' ? 'Use emailed codes' : 'Turn on two-step sign-in',
    app: 'Use an authenticator app',
    off: 'Turn off two-step sign-in',
    recovery: 'New recovery codes',
  })[change]
/** What the change does, said before the code is typed. */
export const changeText = (change: TwoStepChange): string =>
  ({
    email: 'From now on, we email you a code when you sign in with your password on a new device.',
    app: "First we check it's you. Then you add SchoolMule to the app.",
    off: 'Your password alone will open your account again.',
    recovery: 'Your old recovery codes stop working.',
  })[change]
export const changeDone = (change: TwoStepChange): string =>
  ({
    email: 'Two-step sign-in is on. Codes come by email.',
    app: 'Two-step sign-in is on, with your authenticator app.',
    off: 'Two-step sign-in is off.',
    recovery: 'Your new recovery codes are ready.',
  })[change]

const day = (iso: string): string => new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })
export const deviceText = (d: RememberedDevice): string => `Last used ${day(d.lastUsedAt)}. Remembered until ${day(d.until)}.`

export const OPEN_IN_APP = 'Is the app on this phone? Add SchoolMule to it'

/** The key in groups of four, which is how people read it out of a page. */
export const spacedKey = (key: string): string => key.replace(/(.{4})(?=.)/g, '$1 ')

export const RECOVERY_INTRO = "Keep these somewhere safe that isn't your phone. Each one signs you in once when you don't have the app. We can't show them again."
export const recoveryFile = (codes: string[], email: string): string =>
  ['SchoolMule recovery codes', email, '', ...codes, '', 'Each code works once, in place of the code from your authenticator app.', ''].join('\n')

// ── The school ─────────────────────────────────────────────────
export const SCHOOL_CHOICES: readonly { ask: SchoolAsks; label: string; hint: string }[] = [
  { ask: 'off', label: 'Nobody', hint: 'People can still turn it on for themselves in Settings.' },
  { ask: 'admins', label: 'Administrators', hint: 'Everyone with an administrator account.' },
  { ask: 'staff', label: 'All staff', hint: 'Administrators and teachers.' },
]
export const SCHOOL_INTRO = "Ask for a 6-digit code after the password, on a device SchoolMule doesn't know. Parents and students aren't asked."
/** What turning it on means for the people it covers. */
export const SCHOOL_MEANS = "The code is emailed the next time they sign in with a password. Nobody is signed out now. Someone with an older version of the phone app has to update it before they can sign in there."

// ── The office, on one account ─────────────────────────────────
export const METHOD_WORDS: Record<TwoStepMethod, string> = { email: 'Emailed codes', app: 'Authenticator app' }
export const methodWords = (method: TwoStepMethod | null | undefined): string => (method ? METHOD_WORDS[method] : 'Off')
export const removeAppText = (name: string): string =>
  `Do this when ${name} has lost the phone with the app on it, and only once you are sure it is really them asking. They get codes by email instead, and we email them that the app was removed.`

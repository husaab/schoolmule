// services/types/schoolSignup.d.ts
// Starting a school from the website (/start): /api/public/school-signup.

import type { LoginResponse } from './auth'

/** About how many students the school has. */
export type SizeBand = 'under_50' | '50_150' | '150_300' | 'over_300'

/** How many terms the school year has. The school starts with them. */
export type TermCount = 2 | 3 | 4

/** GET /status. Closed when sign-up is switched off or today's limit is reached. */
export interface SignupStatus {
  open: boolean
}

export interface CodeRequest {
  fullName: string
  email: string
  /** The honeypot: people never see it, bots fill it in. */
  website: string
}

/** The same answer whether or not the address already has an account. */
export interface CodeSent {
  signupId: string
  resendInSeconds: number
}

/** The email is proved. The ticket opens the next step, and only that. */
export interface SignupProof {
  ticket: string
  email: string
  fullName: string
}

export interface LinkNameCheck {
  linkName: string
  available: boolean
  reason: null | 'taken' | 'reserved' | 'invalid'
  suggestion: string | null
}

export interface CreateSchoolRequest {
  ticket: string
  schoolName: string
  linkName: string
  grades: string[]
  sizeBand: SizeBand
  termCount: TermCount
  acceptTerms: true
  /** Needed when a code proved the email (400 PASSWORD_NEEDED, PASSWORD_WEAK); with Google it may be left out. */
  password?: string
  /** How they heard of SchoolMule (HEARD_FROM), when they said. */
  heardFrom?: string
  /** The word after ?from= in the link they followed. */
  cameFrom?: string
}

/** What a sign-in returns: the founder is signed in to the new school. */
export type NewSchoolSession = LoginResponse['data']

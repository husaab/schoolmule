// services/schoolSignupService.ts
// Starting a school from the website (/start). Nobody is signed in until
// createSchool answers. The code and the ticket travel in the body, never in
// an address. Failures throw ApiError with the server's code (lib/schoolStart
// has the sentences).

import apiClient from './apiClient'
import { apiUpload } from './apiUpload'
import type { SchoolLogoResult } from './types/observeSchools'
import type {
  CodeRequest, CodeSent, CreateSchoolRequest, LinkNameCheck, NewSchoolSession, SignupProof, SignupStatus,
} from './types/schoolSignup'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/public/school-signup'
const post = async <T>(path: string, body: unknown): Promise<T> =>
  (await apiClient<Envelope<T>>(`${base}${path}`, { method: 'POST', body })).data

export const getSignupStatus = async (): Promise<SignupStatus> => (await apiClient<Envelope<SignupStatus>>(`${base}/status`)).data

/** Email a 6-digit code. The answer is the same when the address already has an account. */
export const requestCode = (body: CodeRequest) => post<CodeSent>('/code', body)

export const verifyCode = (body: { signupId: string; code: string }) => post<SignupProof>('/verify', body)

/** `code` comes from Google's popup (hooks/useGoogleSignIn). Answers a ticket, not a session. */
export const continueWithGoogle = (body: { code: string }) => post<SignupProof>('/google', body)

export const checkLinkName = (body: { ticket: string; name: string; linkName?: string }) => post<LinkNameCheck>('/check', body)

/** Makes the school and its first admin, and answers what a sign-in does. */
export const createSchool = (body: CreateSchoolRequest) => post<NewSchoolSession>('/school', body)

/** The logo picked on /start, sent with the session createSchool just answered. */
export const uploadNewSchoolLogo = async (file: File, token: string): Promise<SchoolLogoResult> => {
  const form = new FormData()
  form.append('logo', file, file.name)
  return (await apiUpload<Envelope<SchoolLogoResult>>('/school-setup/logo', form, { method: 'PUT', token })).data
}

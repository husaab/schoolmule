// services/schoolSetupService.ts
// Setting up a school from the inside: the Get started checklist, the school's
// own logo and its sign-up page's QR code. Always the caller's own school.

import apiClient from './apiClient'
import { apiUpload } from './apiUpload'
import type { SchoolLogoResult } from './types/observeSchools'
import type { SchoolSetup, SignupQr } from './types/schoolSetup'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/school-setup'

export const getSchoolSetup = async (): Promise<SchoolSetup> => (await apiClient<Envelope<SchoolSetup>>(base)).data

/** The sign-up link was copied, or its QR code or poster taken. Only the first time counts. */
export const markSignupShared = () => apiClient<Envelope<unknown>>(`${base}/shared`, { method: 'POST' })

/** Hides Get started for the school's admins; reopenSetup brings it back. */
export const dismissSetup = () => apiClient<Envelope<unknown>>(`${base}/dismiss`, { method: 'POST' })
export const reopenSetup = () => apiClient<Envelope<unknown>>(`${base}/reopen`, { method: 'POST' })

/** The school's logo in the menu, on its sign-up page and in emails (also what /start sends). */
export const uploadSchoolLogo = async (file: File): Promise<SchoolLogoResult> => {
  const form = new FormData()
  form.append('logo', file, file.name)
  return (await apiUpload<Envelope<SchoolLogoResult>>(`${base}/logo`, form, { method: 'PUT' })).data
}

export const removeSchoolLogo = async (): Promise<{ logoUrl: null }> =>
  (await apiClient<Envelope<{ logoUrl: null }>>(`${base}/logo`, { method: 'DELETE' })).data

export const getSignupQr = async (): Promise<SignupQr> => (await apiClient<Envelope<SignupQr>>(`${base}/signup-qr`)).data

// src/lib/passwordSettings.ts
// Settings → password. Someone who knows their password changes it with the
// current one; someone who joined with Google or Apple (user.hasPassword
// false) sets one without it, within an hour of signing in (the API asks for
// a fresh sign-in otherwise: REAUTH_REQUIRED). The app copies this file.

import { isApiError } from '@/services/apiClient'

export const SETTINGS_PASSWORD_MIN = 6

export type PasswordMode = 'change' | 'set'

/** `hasPassword` unknown (an older session) reads as "change": the API decides anyway. */
export const passwordModeFor = (hasPassword: boolean | undefined): PasswordMode => (hasPassword === false ? 'set' : 'change')

export interface PasswordDraft {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

/** What stops the form from being sent, or null when it can go. */
export function passwordDraftError(mode: PasswordMode, d: PasswordDraft): string | null {
  if (mode === 'change' && !d.oldPassword) return 'Enter your current password.'
  if (!d.newPassword) return mode === 'set' ? 'Choose a password.' : 'Enter a new password.'
  if (d.newPassword.length < SETTINGS_PASSWORD_MIN) return `Your password must be at least ${SETTINGS_PASSWORD_MIN} characters.`
  if (d.newPassword !== d.confirmPassword) return "The passwords don't match."
  return null
}

/** What to tell them when the API refuses. `reauth`: they need to sign out and in again. */
export function passwordSaveFailure(err: unknown): { message: string; reauth: boolean } {
  if (isApiError(err)) {
    if (err.code === 'REAUTH_REQUIRED') {
      return { message: 'For your security, sign out and sign in again, then set your password.', reauth: true }
    }
    if (err.code === 'CURRENT_PASSWORD_WRONG') {
      return { message: "Your current password isn't right.", reauth: false }
    }
    if (err.message) return { message: err.message, reauth: false }
  }
  return { message: "Your password couldn't be saved. Try again.", reauth: false }
}

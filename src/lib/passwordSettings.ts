// src/lib/passwordSettings.ts
// Settings → password, and Get started. Someone who knows their password
// changes it with the current one; someone who has none (user.hasPassword
// false: they joined with Google, Apple or an email code) sets one without it,
// within an hour of signing in. After that the API answers REAUTH_REQUIRED and
// they are offered an emailed link, because someone who joined with a code has
// no other way to sign in again. The app copies this file.

import { isApiError } from '@/services/apiClient'

export const SETTINGS_PASSWORD_MIN = 6

export type PasswordMode = 'change' | 'set'

/** `hasPassword` unknown (an older session) reads as "change": the API decides anyway. */
export const passwordModeFor = (hasPassword: boolean | undefined): PasswordMode => (hasPassword === false ? 'set' : 'change')

/** What someone with no password is told about choosing one. */
export const noPasswordText = (email: string | null): string =>
  `You don’t have a password yet. Choose one to sign in with ${email ?? 'your email'}.`

export const passwordSetText = (email: string | null): string =>
  `Password set. You can now sign in with ${email ?? 'your email'} and this password.`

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

/** What to tell them when the API refuses. `reauth`: offer the link "Forgot your password?" sends (requestPasswordReset). */
export function passwordSaveFailure(err: unknown): { message: string; reauth: boolean } {
  if (isApiError(err)) {
    if (err.code === 'REAUTH_REQUIRED') {
      return { message: 'You signed in a while ago, so we need to check it’s you. We can email you a link to choose your password.', reauth: true }
    }
    if (err.code === 'CURRENT_PASSWORD_WRONG') {
      return { message: "Your current password isn't right.", reauth: false }
    }
    if (err.message) return { message: err.message, reauth: false }
  }
  return { message: "Your password couldn't be saved. Try again.", reauth: false }
}

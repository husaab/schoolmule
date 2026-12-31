import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { noPasswordText, passwordDraftError, passwordModeFor, passwordSaveFailure, passwordSetText } from './passwordSettings'

describe('passwordSettings', () => {
  it('offers "set" only when the account is known to have no password', () => {
    expect(passwordModeFor(false)).toBe('set')
    expect(passwordModeFor(true)).toBe('change')
    expect(passwordModeFor(undefined)).toBe('change')
  })

  it('a first password needs no current one; a change does', () => {
    const d = { oldPassword: '', newPassword: 'long-enough', confirmPassword: 'long-enough' }
    expect(passwordDraftError('set', d)).toBeNull()
    expect(passwordDraftError('change', d)).toBe('Enter your current password.')
  })

  it('checks length and the confirmation', () => {
    expect(passwordDraftError('set', { oldPassword: '', newPassword: '12345', confirmPassword: '12345' }))
      .toBe('Your password must be at least 6 characters.')
    expect(passwordDraftError('set', { oldPassword: '', newPassword: 'long-enough', confirmPassword: 'long-enougj' }))
      .toBe("The passwords don't match.")
  })

  it('tells someone with no password what one is for, whichever way they joined', () => {
    expect(noPasswordText('admin@example.test')).toBe('You don’t have a password yet. Choose one to sign in with admin@example.test.')
    expect(noPasswordText(null)).toBe('You don’t have a password yet. Choose one to sign in with your email.')
    expect(noPasswordText('admin@example.test')).not.toMatch(/Google|Apple/)
    expect(passwordSetText('admin@example.test')).toBe('Password set. You can now sign in with admin@example.test and this password.')
  })

  it('offers an emailed link when the sign-in is too old: someone who joined with an email code can’t just sign in again', () => {
    const failure = passwordSaveFailure(new ApiError('x', { status: 403, code: 'REAUTH_REQUIRED' }))
    expect(failure.reauth).toBe(true)
    expect(failure.message).toMatch(/email you a link/)
    expect(failure.message).not.toMatch(/sign out/i)
  })

  it('turns refusals into words', () => {
    expect(passwordSaveFailure(new ApiError('x', { status: 400, code: 'CURRENT_PASSWORD_WRONG' })).message)
      .toBe("Your current password isn't right.")
    expect(passwordSaveFailure(new Error('network')).message).toBe("Your password couldn't be saved. Try again.")
  })
})

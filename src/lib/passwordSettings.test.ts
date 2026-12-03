import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { passwordDraftError, passwordModeFor, passwordSaveFailure } from './passwordSettings'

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

  it('turns refusals into words', () => {
    expect(passwordSaveFailure(new ApiError('x', { status: 403, code: 'REAUTH_REQUIRED' })).reauth).toBe(true)
    expect(passwordSaveFailure(new ApiError('x', { status: 400, code: 'CURRENT_PASSWORD_WRONG' })).message)
      .toBe("Your current password isn't right.")
    expect(passwordSaveFailure(new Error('network')).message).toBe("Your password couldn't be saved. Try again.")
  })
})

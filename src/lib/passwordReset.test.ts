import { describe, it, expect } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { minPasswordLength, passwordRuleFrom, passwordSavedText, resetFailure, resetPageKind } from './passwordReset'

const apiError = (status: number, message: string, code: string | null = null) => new ApiError(message, { status, code })

describe('passwordRuleFrom', () => {
  it('reads the student rule and treats anything else as standard', () => {
    expect(passwordRuleFrom('student')).toBe('student')
    expect(passwordRuleFrom('standard')).toBe('standard')
    // A backend that predates the field sends nothing.
    expect(passwordRuleFrom(undefined)).toBe('standard')
  })

  it('matches the server minimums', () => {
    expect(minPasswordLength('student')).toBe(8)
    expect(minPasswordLength('standard')).toBe(6)
  })
})

describe('resetPageKind', () => {
  const account = { email: 'admin@example.test' }

  it('an invitation is one only when its email says so (invite=1)', () => {
    expect(resetPageKind(true, account)).toBe('join')
    // The welcome email's link, and "Forgot your password?" before an invite was taken up.
    expect(resetPageKind(false, account)).toBe('first')
  })

  it('keeps its words for an ordinary reset, and for an invite link the server says nothing about', () => {
    expect(resetPageKind(false, null)).toBe('reset')
    expect(resetPageKind(true, null)).toBe('welcome')
  })
})

describe('passwordSavedText', () => {
  it('a first password was never "reset", signed in or out, invited or not', () => {
    for (const kind of ['join', 'first'] as const) {
      for (const signedIn of [true, false]) expect(passwordSavedText(kind, signedIn), kind).toBe('Password saved. Use it the next time you sign in.')
    }
  })

  it('an ordinary reset keeps its words', () => {
    expect(passwordSavedText('reset', false)).toBe('Password reset successfully. You can now log in.')
    expect(passwordSavedText('welcome', false)).toBe('Password set. You can now log in.')
    expect(passwordSavedText('reset', true)).toBe('Password reset successfully. Use it the next time you sign in.')
  })
})

describe('resetFailure', () => {
  it('a dead link, by code or by the older message', () => {
    expect(resetFailure(apiError(400, 'Invalid or expired token.', 'RESET_LINK_INVALID'))).toEqual({ kind: 'dead_link' })
    expect(resetFailure(apiError(400, 'Invalid or expired token.'))).toEqual({ kind: 'dead_link' })
  })

  it('a Google-only school blocks the password form', () => {
    const msg = 'Your school uses Google to sign in. Tap Continue with Google.'
    expect(resetFailure(apiError(403, msg, 'PASSWORD_SIGN_IN_OFF'))).toEqual({ kind: 'blocked', message: msg })
  })

  it("keeps the server's words for a refusal the person can act on", () => {
    expect(resetFailure(apiError(400, "Don't use your name in your password.", 'PASSWORD_WEAK')))
      .toEqual({ kind: 'message', message: "Don't use your name in your password." })
    expect(resetFailure(apiError(429, 'Too many login attempts. Please try again later.')))
      .toEqual({ kind: 'message', message: 'Too many login attempts. Please try again later.' })
  })

  it('a crash or a dropped connection is unknown', () => {
    expect(resetFailure(apiError(500, 'Internal server error'))).toEqual({ kind: 'unknown' })
    expect(resetFailure(new TypeError('Failed to fetch'))).toEqual({ kind: 'unknown' })
  })
})

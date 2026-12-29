// What someone reads when an email they typed addresses for is refused.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { emailRefusalText } from './emailRefusals'

const refused = (code: string | null, message = 'server words') => new ApiError(message, { status: 400, code })

describe('emailRefusalText', () => {
  it.each([
    ['EMAILS_FULL', "Your school has reached today's email limit. Try again tomorrow."],
    ['TOO_MANY_RECIPIENTS', 'Send to at most 12 addresses at a time.'],
    ['BAD_INPUT', 'Enter one email address in each box.'],
  ])('%s: the server says what stopped it, limits included', (code, said) => {
    expect(emailRefusalText(refused(code, said), 'x')).toBe(said)
    expect(emailRefusalText(refused(code, ''), 'Failed to send')).toBe('Failed to send')
  })

  it('leaves everything else to the dialog', () => {
    expect(emailRefusalText(refused('SOMETHING_NEW'), 'Failed to send')).toBe('Failed to send')
    expect(emailRefusalText(refused(null), 'Failed to send')).toBe('Failed to send')
    expect(emailRefusalText(new TypeError('Failed to fetch'), 'Failed to send')).toBe('Failed to send')
  })
})

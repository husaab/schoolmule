// What someone reads when an email they typed addresses for is refused.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { emailRefusalText } from './emailRefusals'

const refused = (code: string | null, message = 'server words') => new ApiError(message, { status: 400, code })

describe('emailRefusalText', () => {
  it('says what stopped it', () => {
    expect(emailRefusalText(refused('EMAILS_FULL'), 'x')).toBe("Your school has reached today's email limit. Try again tomorrow.")
    expect(emailRefusalText(refused('TOO_MANY_RECIPIENTS'), 'x')).toBe('Send to at most 10 addresses at a time.')
    expect(emailRefusalText(refused('BAD_INPUT', 'Enter one email address in each box.'), 'x')).toBe('Enter one email address in each box.')
  })

  it('leaves everything else to the dialog', () => {
    expect(emailRefusalText(refused('SOMETHING_NEW'), 'Failed to send')).toBe('Failed to send')
    expect(emailRefusalText(refused(null), 'Failed to send')).toBe('Failed to send')
    expect(emailRefusalText(new TypeError('Failed to fetch'), 'Failed to send')).toBe('Failed to send')
  })
})

import { describe, expect, it } from 'vitest'
import type { InviteResult } from '@/services/types/messaging'
import { inviteLimitNote } from './messageInvites'

const row = (name: string, over: Partial<InviteResult> = {}): InviteResult => ({ linkId: name, name, status: 'failed', code: 'INVITES_FULL', ...over })

describe('inviteLimitNote', () => {
  it('names who wasn’t invited because the day’s invites are used up', () => {
    expect(inviteLimitNote([row('Test Parent')])).toBe(
      "Test Parent wasn't invited: today's invite limit is reached. They'll be invited with your next message tomorrow.",
    )
    expect(inviteLimitNote([row('Test Parent'), row('Test Guardian')])).toBe(
      "Test Parent and Test Guardian weren't invited: today's invite limit is reached. They'll be invited with your next message tomorrow.",
    )
  })

  it('leaves out everyone else', () => {
    expect(inviteLimitNote([row('Invited Parent', { status: 'invited', code: undefined }), row('Test Parent')])).toMatch(/^Test Parent wasn't/)
  })

  it('is nothing for any other answer, or an older server’s', () => {
    expect(inviteLimitNote(undefined)).toBeNull()
    expect(inviteLimitNote([])).toBeNull()
    expect(inviteLimitNote([row('A', { status: 'invited', code: undefined }), row('B', { status: 'linked', code: undefined }), row('C', { status: 'skipped', code: undefined })])).toBeNull()
    expect(inviteLimitNote([row('A', { code: undefined }), row('B', { code: 'SOMETHING_ELSE' })])).toBeNull()
  })
})

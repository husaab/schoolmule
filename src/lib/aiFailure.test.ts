import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { AiRefused, aiFailure, refusedBy } from './aiFailure'

const PAUSED = "AI features aren't available at your school right now."
const answer = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
const FALLBACK = 'Failed to generate comment. Please try again.'

describe('an AI request that was refused', () => {
  it('a read-only school: the server’s sentence, as a notice, with nothing to try again', async () => {
    const err = await refusedBy(answer(429, { error: PAUSED, code: 'AI_LIMIT_SCHOOL_PAUSED' }))
    expect(err).toBeInstanceOf(AiRefused)
    expect(aiFailure(err, FALLBACK)).toEqual({ text: PAUSED, paused: true, retry: false })
    // The same from a request that goes straight to the backend (certificate ideas).
    expect(aiFailure(new ApiError(PAUSED, { status: 429, code: 'AI_LIMIT_SCHOOL_PAUSED' }), FALLBACK)).toEqual({ text: PAUSED, paused: true, retry: false })
    expect(PAUSED).not.toMatch(/plan|upgrade|pay|trial/i)
  })

  it('a limit: the server says when it is over, so no "try again" beside it', async () => {
    for (const code of ['AI_LIMIT_USER_DAILY', 'AI_LIMIT_SCHOOL_MONTHLY']) {
      expect(aiFailure(await refusedBy(answer(429, { error: 'It resets tomorrow.', code })), FALLBACK), code).toEqual({ text: 'It resets tomorrow.', paused: false, retry: false })
    }
    // This one says to try again in a few minutes.
    expect(aiFailure(await refusedBy(answer(429, { error: 'Try again in a few minutes.', code: 'AI_LIMIT_UNREADABLE' })), FALLBACK)).toEqual({ text: 'Try again in a few minutes.', paused: false, retry: true })
  })

  it('anything else keeps the page’s own words', async () => {
    const failed = { text: FALLBACK, paused: false, retry: true }
    expect(aiFailure(await refusedBy(answer(500, { error: 'model down' })), FALLBACK)).toEqual(failed)
    expect(aiFailure(await refusedBy(answer(502, '<html>')), FALLBACK)).toEqual(failed)
    expect(aiFailure(new TypeError('Failed to fetch'), FALLBACK)).toEqual(failed)
    expect(aiFailure('odd', FALLBACK)).toEqual(failed)
    // A page that shows the route's message still can.
    expect((await refusedBy(answer(500, { error: 'model down' }))).message).toBe('model down')
    expect((await refusedBy(answer(502, '<html>'), 'Chat failed')).message).toBe('Chat failed')
  })
})

// A refusal's sentence and the link inside it are written in two places
// (lib/schoolStart and parts.tsx): rewording one must not lose the other.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { startErrorText } from '@/lib/schoolStart'
import { ApiError } from '@/services/apiClient'
import { FailureNote, failureOf, WAYS_ON } from './parts'

const note = (code: string | null, text: string) => renderToStaticMarkup(createElement(FailureNote, { failure: { code, text } }))
const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'")

describe('failureOf', () => {
  it('says the email didn’t go out, though the server answers 500 for it', () => {
    expect(failureOf(new ApiError('x', { status: 500, code: 'EMAIL_FAILED' }))).toEqual({
      code: 'EMAIL_FAILED', text: "We couldn't send the email just now. Try again in a minute.",
    })
    // Any other failure of the server's keeps its words to itself.
    expect(failureOf(new ApiError('relation "x" does not exist', { status: 500 })).text).toBe('Something went wrong. Please try again.')
  })
})

describe('FailureNote', () => {
  it.each(Object.entries(WAYS_ON))('%s links the words that lead on, once, and keeps the sentence whole', (code, { words, href }) => {
    const sentence = startErrorText(code, '')
    expect(sentence.split(words)).toHaveLength(2)
    const html = note(code, sentence)
    expect(html).toMatch(new RegExp(`<a [^>]*href="${href}"[^>]*>${words}</a>`))
    expect(plain(html)).toBe(sentence)
  })

  it('has no link for any other refusal', () => {
    expect(note('TOO_MANY', 'Wait a while, then try again.')).not.toContain('<a ')
    expect(note(null, 'Something went wrong.')).not.toContain('<a ')
  })
})

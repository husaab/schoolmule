// The days the pricing page names, once the visitor's own day is known and before.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PRICE_CHOICES } from '@/lib/marketing/pricing'
import PricePicker from './PricePicker'
import TrialTimeline from './TrialTimeline'
import { useTorontoToday } from './useTorontoToday'

vi.mock('./useTorontoToday', () => ({ useTorontoToday: vi.fn() }))

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
const timeline = () => text(renderToStaticMarkup(createElement(TrialTimeline)))
const picker = () => text(renderToStaticMarkup(createElement(PricePicker, { choices: PRICE_CHOICES, startWith: 'medium', from: 'test' })))

describe('a school that starts on January 2', () => {
  beforeEach(() => void vi.mocked(useTorontoToday).mockReturnValue('2027-01-02'))

  it('is told the last day it is free', () => {
    expect(picker()).toContain('$0 today. Free through February 1, with no card.')
    expect(timeline()).toContain('If you start today, it’s free through February 1.')
  })

  it('reads each thing beside the day it happens', () => {
    for (const said of [
      'January 2 Your school works straight away',
      'January 25 We email you a reminder, a week before',
      'February 1 Your last free day.',
      'February 9 No plan yet? Your school is read-only until you choose.',
    ]) expect(timeline()).toContain(said)
  })
})

describe('the page as it was made, on some other day', () => {
  beforeEach(() => void vi.mocked(useTorontoToday).mockReturnValue(null))

  it('names no day', () => {
    expect(timeline()).toContain('If you start today, it’s free for 30 days.')
    for (const said of ['Today Your school works', 'In 23 days We email', 'In 30 days Your last free day', 'In 38 days No plan yet?']) expect(timeline()).toContain(said)
    expect(timeline() + picker()).not.toMatch(/January|February|null|Invalid/)
  })
})

import { describe, expect, it } from 'vitest'
import { applyDefaultAnswers, unansweredQuestionIds } from './questions'
import { applyPatch } from './patch'
import type { ReadResult } from './types'
import { mapleSetup } from '@/test/timetableFixtures'

const readResult = (): ReadResult => ({
  setup: mapleSetup(),
  questions: [
    {
      id: 'q1',
      text: 'Who is "no more than 3 in a row" for?',
      options: [
        { label: 'Teachers', patch: [{ op: 'replace', path: '/people/0/name', value: 'Teachers first' }] },
        { label: 'Each class', patch: [{ op: 'replace', path: '/people/0/name', value: 'Classes first' }] },
      ],
    },
    {
      id: 'q2',
      text: 'How should the spare periods split?',
      options: [{ label: 'Math gets them', patch: [{ op: 'replace', path: '/activities/0/perWeek', value: 5 }] }],
    },
    { id: 'q3', text: 'Nothing to pick here', options: [] },
  ],
  assumptions: [],
  unhandled: [],
  quickCheck: { fits: true, items: [] },
  summary: '',
})

describe('unansweredQuestionIds', () => {
  it('lists the questions still open that have something to pick', () => {
    expect(unansweredQuestionIds(readResult(), {})).toEqual(['q1', 'q2'])
    expect(unansweredQuestionIds(readResult(), { q1: 1 })).toEqual(['q2'])
    expect(unansweredQuestionIds(readResult(), { q1: 0, q2: 0 })).toEqual([])
    expect(unansweredQuestionIds(null, {})).toEqual([])
  })
})

describe('applyDefaultAnswers', () => {
  it("gives each unanswered question's first option, in order", () => {
    const rr = readResult()
    expect(applyDefaultAnswers(rr, {})).toEqual([rr.questions[0].options[0].patch, rr.questions[1].options[0].patch])
    expect(applyDefaultAnswers(rr, { q1: 1 })).toEqual([rr.questions[1].options[0].patch])
    expect(applyDefaultAnswers(rr, { q1: 1, q2: 0 })).toEqual([])
  })

  it('leaves answered questions as the person chose', () => {
    const rr = readResult()
    let setup = applyPatch(rr.setup, rr.questions[0].options[1].patch)
    for (const patch of applyDefaultAnswers(rr, { q1: 1 })) setup = applyPatch(setup, patch)
    expect(setup.people[0].name).toBe('Classes first')
    expect(setup.activities[0].perWeek).toBe(5)
  })

  it('gives nothing without a read', () => {
    expect(applyDefaultAnswers(null, {})).toEqual([])
  })
})

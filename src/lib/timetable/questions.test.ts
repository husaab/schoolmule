import { describe, expect, it } from 'vitest'
import {
  applyDefaultAnswers, defaultAnswerIds, openQuestionIds, patchStillFits, questionMarks, rebasedAnswer, retiredQuestionIds,
  unansweredQuestionIds,
} from './questions'
import { applyPatch } from './patch'
import type { ReadResult, SetupRule, TimetableSetup } from './types'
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

const rule = (id: string): SetupRule => ({
  id, kind: 'spread', strength: 'must', target: { activityIds: ['math'] }, params: { maxPerDay: 1 }, source: { quote: 'q' }, text: '',
})

/** A read with two rules, and questions that point at a rule and at lessons. */
const pointed = (): ReadResult => {
  const setup: TimetableSetup = { ...mapleSetup(), rules: [rule('r1'), rule('r2')] }
  return {
    ...readResult(),
    setup,
    questions: [
      {
        id: 'strict', text: 'Is this a must?', ruleId: 'r2',
        options: [
          { label: 'Must', patch: [{ op: 'replace', path: '/rules/1/strength', value: 'must' }] },
          { label: 'Prefer', patch: [{ op: 'replace', path: '/rules/1/strength', value: 'prefer' }] },
        ],
      },
      {
        id: 'pe-count', text: 'Twice a week?', activityIds: ['pe'],
        options: [{ label: 'Yes', patch: [{ op: 'replace', path: '/activities/1/perWeek', value: 2 }] }],
      },
    ],
  }
}

describe('patchStillFits', () => {
  const read = () => pointed().setup

  it('fits the setup it was written for, and one that only grew', () => {
    const patch = pointed().questions[1].options[0].patch
    expect(patchStillFits(patch, read(), read())).toBe(true)
    const grown = { ...read(), activities: [...read().activities, { id: 'art', name: 'Art', groupIds: ['g5'], peopleIds: [], perWeek: 1 }] }
    expect(patchStillFits(patch, read(), grown)).toBe(true)
  })

  it('follows the item it was about when an index now names something else', () => {
    const patch = pointed().questions[1].options[0].patch
    const mathGone = { ...read(), activities: read().activities.filter((a) => a.id !== 'math') }
    expect(patchStillFits(patch, read(), mathGone)).toBe(true)
    expect(rebasedAnswer(patch, read(), mathGone)).toEqual([{ op: 'replace', path: '/activities/0/perWeek', value: 2 }])
    const swapped = { ...read(), rules: [read().rules[1], read().rules[0]] }
    expect(rebasedAnswer(pointed().questions[0].options[0].patch, read(), swapped)?.[0].path).toBe('/rules/0/strength')
  })

  it('no longer fits once the item it was about is gone', () => {
    const peGone = { ...read(), activities: read().activities.filter((a) => a.id !== 'pe') }
    expect(patchStillFits(pointed().questions[1].options[0].patch, read(), peGone)).toBe(false)
    const r2Gone = { ...read(), rules: [read().rules[0]] }
    expect(patchStillFits(pointed().questions[0].options[0].patch, read(), r2Gone)).toBe(false)
  })

  it('compares items without an id by their value', () => {
    const patch = [{ op: 'replace' as const, path: '/days/0/ranges/0/endMin', value: 900 }]
    expect(patchStillFits(patch, read(), read())).toBe(true)
    const edited = { ...read(), days: read().days.map((d, i) => (i === 0 ? { ...d, ranges: [{ startMin: 540, endMin: 870 }] } : d)) }
    expect(patchStillFits(patch, read(), edited)).toBe(false)
  })

  it('follows its own earlier steps, and appends anywhere', () => {
    const patch = [
      { op: 'add' as const, path: '/rules/-', value: rule('r3') },
      { op: 'replace' as const, path: '/rules/2/strength', value: 'prefer' },
    ]
    expect(patchStillFits(patch, read(), read())).toBe(true)
    const oneRule = { ...read(), rules: [read().rules[0]] }
    // The new rule lands second here, and the step after it follows it there.
    expect(rebasedAnswer(patch, read(), oneRule)?.map((op) => op.path)).toEqual(['/rules/-', '/rules/1/strength'])
    expect(patchStillFits([{ op: 'replace', path: '/rules/1/strength', value: 'prefer' }], read(), oneRule)).toBe(false)
  })

  it('does not fit a patch that cannot apply', () => {
    expect(patchStillFits([{ op: 'replace', path: '/activities/9/perWeek', value: 1 }], read(), read())).toBe(false)
  })
})

describe('retired and open questions', () => {
  it('retires an unanswered question whose patch no longer fits, and keeps the rest open', () => {
    const rr = pointed()
    const r2Gone = { ...rr.setup, rules: [rr.setup.rules[0]] }
    expect(retiredQuestionIds(rr, {}, r2Gone)).toEqual(['strict'])
    expect(openQuestionIds(rr, {}, r2Gone)).toEqual(['pe-count'])
    expect(openQuestionIds(rr, {}, rr.setup)).toEqual(['strict', 'pe-count'])
    expect(retiredQuestionIds(rr, { strict: 0 }, r2Gone)).toEqual([])
    // Only moved: still open.
    const rulesSwapped = { ...rr.setup, rules: [rr.setup.rules[1], rr.setup.rules[0]] }
    expect(retiredQuestionIds(rr, {}, rulesSwapped)).toEqual([])
    expect(openQuestionIds(null, {}, rr.setup)).toEqual([])
  })

  it('defaults only the questions that still fit, checking each after the ones before', () => {
    const rr = pointed()
    const peGone = { ...rr.setup, activities: rr.setup.activities.filter((a) => a.id !== 'pe') }
    expect(defaultAnswerIds(rr, {}, peGone)).toEqual(['strict'])
    expect(applyDefaultAnswers(rr, {}, peGone)).toEqual([rr.questions[0].options[0].patch])
    // Math gone moves PE up: its answer follows it.
    const mathGone = { ...rr.setup, activities: rr.setup.activities.filter((a) => a.id !== 'math') }
    expect(defaultAnswerIds(rr, {}, mathGone)).toEqual(['strict', 'pe-count'])
    expect(applyDefaultAnswers(rr, {}, mathGone)[1]).toEqual([{ op: 'replace', path: '/activities/0/perWeek', value: 2 }])
    expect(defaultAnswerIds(rr, {}, rr.setup)).toEqual(['strict', 'pe-count'])
    expect(defaultAnswerIds(rr, { strict: 1 }, rr.setup)).toEqual(['pe-count'])
  })

  it('marks the rule and the lessons an open question is about, until it is answered or retired', () => {
    const rr = pointed()
    const open = questionMarks(rr, {}, rr.setup)
    expect([...open.rules]).toEqual([['r2', 'strict']])
    expect([...open.activityIds]).toEqual(['pe'])
    const answered = questionMarks(rr, { strict: 0, 'pe-count': 0 }, rr.setup)
    expect(answered.rules.size).toBe(0)
    expect(answered.activityIds.size).toBe(0)
    const rulesSwapped = { ...rr.setup, rules: [rr.setup.rules[1], rr.setup.rules[0]] }
    expect([...questionMarks(rr, {}, rulesSwapped).rules]).toEqual([['r2', 'strict']])
    const r2Gone = { ...rr.setup, rules: [rr.setup.rules[0]] }
    expect(questionMarks(rr, {}, r2Gone).rules.size).toBe(0)
  })
})

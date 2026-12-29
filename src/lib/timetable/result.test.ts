import { describe, expect, it } from 'vitest'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import type { SetupRule, TimetableSetup } from './types'
import { movedPins, optionMeta, preferencesOf, rulesCheck } from './result'

const rule = (id: string, strength: SetupRule['strength'], text: string): SetupRule => ({
  id, kind: 'spread', strength, target: { activityIds: ['math'] }, params: { maxPerDay: 1 }, source: { quote: 'x' }, text,
})

const withRules = (): TimetableSetup => ({
  ...mapleSetup(),
  rules: [rule('r1', 'must', 'Math at most once a day'), rule('r2', 'prefer', 'PE in the morning'), rule('r3', 'prefer', 'No Math after lunch')],
})

describe('rulesCheck', () => {
  it('marks every Must kept, and each Prefer kept or missed from the metrics', () => {
    const metrics = { preferences: { kept: 1, total: 2, missed: [{ ruleId: 'r3', count: 2 }] } }
    expect(rulesCheck(withRules(), metrics)).toEqual([
      { id: 'r1', text: 'Math at most once a day', status: 'must', missed: 0 },
      { id: 'r3', text: 'No Math after lunch', status: 'missed', missed: 2 },
      { id: 'r2', text: 'PE in the morning', status: 'kept', missed: 0 },
    ])
  })

  it('says only "prefer" when it has no metrics to go by', () => {
    expect(rulesCheck(withRules(), undefined).map((r) => r.status)).toEqual(['must', 'prefer', 'prefer'])
    expect(rulesCheck(withRules(), { preferences: 'nonsense' }).map((r) => r.status)).toEqual(['must', 'prefer', 'prefer'])
  })

  it("writes a rule's sentence when it has no text", () => {
    const setup = withRules()
    setup.rules[0] = { ...setup.rules[0], text: '' }
    expect(rulesCheck(setup, undefined)[0].text).not.toBe('')
  })

  it('lists Musts first, then Prefers missed, then Prefers kept', () => {
    const setup = withRules()
    setup.rules = [setup.rules[1], setup.rules[2], setup.rules[0]]
    const metrics = { preferences: { kept: 1, total: 2, missed: [{ ruleId: 'r3', count: 1 }] } }
    expect(rulesCheck(setup, metrics).map((r) => r.id)).toEqual(['r1', 'r3', 'r2'])
  })
})

describe('preferencesOf', () => {
  it('reads the preference counts, or nothing', () => {
    expect(preferencesOf({ preferences: { kept: 2, total: 3, missed: [{ ruleId: 'r', count: 1 }] } })).toEqual({ kept: 2, total: 3, missed: [{ ruleId: 'r', count: 1 }] })
    expect(preferencesOf({ preferences: { kept: 2, total: 3 } })).toEqual({ kept: 2, total: 3, missed: [] })
    expect(preferencesOf(null)).toBeNull()
    expect(preferencesOf({ preferences: { kept: 'a' } })).toBeNull()
  })

  it("keeps a missed rule's own words when the backend sends them", () => {
    expect(preferencesOf({ preferences: { kept: 1, total: 2, missed: [{ ruleId: 'r', text: 'No Math after lunch', count: 2 }] } })?.missed)
      .toEqual([{ ruleId: 'r', text: 'No Math after lunch', count: 2 }])
  })
})

describe('movedPins', () => {
  it('pins the lessons whose day or time changed, with their teacher and room', () => {
    const original = mapleSessions()
    const current = original.map((s) => (s.courseId === 'math' && s.sessionIndex === 0 ? { ...s, day: 2, startMin: 605, endMin: 645 } : s))
    expect(movedPins(original, current)).toEqual([
      { courseId: 'math', sessionIndex: 0, day: 2, startMin: 605, teacherId: 't1', roomId: null },
    ])
  })

  it('keeps the room a moved lesson has', () => {
    const original = mapleSessions()
    const current = original.map((s) => (s.courseId === 'pe' ? { ...s, startMin: 510, endMin: 550 } : s))
    expect(movedPins(original, current)).toEqual([{ courseId: 'pe', sessionIndex: 0, day: 1, startMin: 510, teacherId: 't2', roomId: 'gym' }])
  })

  it('pins nothing when nothing moved, and skips lessons it cannot match', () => {
    expect(movedPins(mapleSessions(), mapleSessions())).toEqual([])
    const extra = [...mapleSessions(), { courseId: 'new', sessionIndex: 0, classGroupId: 'g4', day: 1, startMin: 510, endMin: 550, teacherId: 't1' }]
    expect(movedPins(mapleSessions(), extra)).toEqual([])
  })
})

describe('optionMeta', () => {
  it('reads the line of metrics an option comes with', () => {
    expect(optionMeta({ meta: '4 empty periods between lessons, all week' })).toBe('4 empty periods between lessons, all week')
    expect(optionMeta({ meta: { text: 'Most even days' } })).toBe('Most even days')
    expect(optionMeta({ meta: 3 })).toBe('')
    expect(optionMeta({})).toBe('')
  })
})

import { describe, expect, it } from 'vitest'
import {
  RULE_KINDS, RULE_TARGETS, finishRule, isAlwaysKept, isAssumed, newRule, ruleCardText, ruleProblem, ruleSentence,
  ruleTargetKeys, sourceLine, toggleStrength, withKind,
} from './rules'
import type { SetupRule, TimetableSetup } from './types'
import { mapleSetup } from '@/test/timetableFixtures'

const rule = (over: Partial<SetupRule>): SetupRule => ({
  id: 'r1',
  kind: 'window',
  strength: 'must',
  target: {},
  params: {},
  source: { quote: '' },
  text: '',
  ...over,
})

const setup = (): TimetableSetup => {
  const s = mapleSetup()
  s.activities.push({ id: 'math5', name: 'Math', groupIds: ['g5'], peopleIds: ['t1'], perWeek: 2 })
  s.activities.push({ id: 'art', name: 'Art', groupIds: ['g5'], peopleIds: ['t2'], perWeek: 1 })
  return s
}

describe('ruleSentence', () => {
  it('names the people and places a lesson rule is narrowed to', () => {
    const s = setup()
    const morning = { mode: 'only', windows: [{ startMin: 510, endMin: 685 }] }
    expect(ruleSentence(rule({ target: { activityIds: ['pe'], groupIds: ['g4'], peopleIds: ['t2'], placeIds: ['gym'] }, params: morning }), s))
      .toBe('PE for Grade 4 with Other Teacher in Gym: only from 8:30 to 11:25')
    expect(ruleSentence(rule({ kind: 'avoid_after', target: { placeIds: ['gym'] }, params: { breakId: 'lunch' } }), s))
      .toBe('Lessons in Gym: not right after Lunch')
  })

  it('says when lessons can happen', () => {
    const s = setup()
    expect(ruleSentence(rule({ target: { activityIds: ['math'] }, params: { mode: 'only', windows: [{ startMin: 510, endMin: 685 }] } }), s))
      .toBe('Math: only from 8:30 to 11:25')
    expect(ruleSentence(rule({
      target: { activityIds: ['pe'], groupIds: ['g5'] },
      params: { mode: 'never', windows: [{ dayId: 'tue', startMin: 510, endMin: 900 }] },
    }), s)).toBe('PE for Grade 5: never on Tuesday')
  })

  it('says when someone is available, naming a whole day as just the day', () => {
    const s = setup()
    expect(ruleSentence(rule({
      kind: 'availability', target: { peopleIds: ['t2'] },
      params: { mode: 'never', windows: [{ dayId: 'mon', startMin: 510, endMin: 900 }] },
    }), s)).toBe('Other Teacher: not available on Monday')
    expect(ruleSentence(rule({
      kind: 'availability', target: { peopleIds: ['t1'] },
      params: { mode: 'only', windows: [{ dayId: 'mon', startMin: 510, endMin: 685 }, { dayId: 'tue', startMin: 510, endMin: 685 }] },
    }), s)).toBe('Test Teacher: only available on Monday from 8:30 to 11:25 or on Tuesday from 8:30 to 11:25')
  })

  it('says how lessons spread over the week', () => {
    const s = setup()
    expect(ruleSentence(rule({ kind: 'spread', target: { activityIds: ['math'] }, params: { maxPerDay: 1, notConsecutiveDays: true } }), s))
      .toBe('Math: at most 1 a day, not on days in a row')
    expect(ruleSentence(rule({ kind: 'spread', target: { activityIds: ['math'] }, params: { maxDaysWithRepeats: 2 } }), s))
      .toBe('Math: more than 1 a day on at most 2 days')
  })

  it('says how many in a row, and who for', () => {
    const s = setup()
    expect(ruleSentence(rule({ kind: 'consecutive', params: { maxInRow: 3 } }), s)).toBe('Everyone: no more than 3 in a row')
    expect(ruleSentence(rule({ kind: 'consecutive', target: { peopleIds: ['t1'], groupIds: ['g4'] }, params: { maxInRow: 3 } }), s))
      .toBe('Test Teacher and Grade 4: no more than 3 in a row')
    expect(ruleSentence(rule({ kind: 'consecutive', target: { peopleIds: ['t1'] }, params: { maxInRow: 2, breakMinutes: 15 } }), s))
      .toBe('Test Teacher: no more than 2 in a row, a 15-minute gap starts a new run')
  })

  it('says the most per day or week, and spares', () => {
    const s = setup()
    expect(ruleSentence(rule({ kind: 'load', target: { peopleIds: ['t1'] }, params: { maxPerDay: 5, maxPerWeek: 20, maxDaysPerWeek: 4 } }), s))
      .toBe('Test Teacher: at most 5 a day, at most 20 a week, on at most 4 days a week')
    expect(ruleSentence(rule({ kind: 'load', target: { peopleIds: ['t1'] }, params: { maxSparesPerDay: 1 } }), s))
      .toBe('Test Teacher: at most 1 spare a day')
    expect(ruleSentence(rule({ kind: 'load', target: { peopleIds: ['t1'] }, params: { maxSparesPerDay: 2 } }), s))
      .toBe('Test Teacher: at most 2 spares a day')
    expect(ruleSentence(rule({ kind: 'load', target: { peopleIds: ['t1'] }, params: { maxSparesPerDay: 0 } }), s))
      .toBe('Test Teacher: no spares in the day')
    expect(ruleSentence(rule({ kind: 'load', target: { groupIds: ['g4'] }, params: { maxPerDay: 1 } }), s))
      .toBe('Grade 4: at most 1 a day')
  })

  it('says same time, order and after a break', () => {
    const s = setup()
    expect(ruleSentence(rule({ kind: 'same_time', target: { activityIds: ['math'] } }), s)).toBe('Math: at the same time each day')
    expect(ruleSentence(rule({ kind: 'order', target: { activityIds: ['pe'] }, params: { beforeActivityIds: ['math'] } }), s))
      .toBe('PE: after Math on the same day')
    expect(ruleSentence(rule({ kind: 'avoid_after', target: { activityIds: ['math'] }, params: { breakId: 'lunch' } }), s))
      .toBe('Math: not right after Lunch')
  })

  it('names a subject once even when several classes have it, and lists three as "a, b and c"', () => {
    const s = setup()
    expect(ruleSentence(rule({ kind: 'same_time', target: { activityIds: ['math', 'math5'] } }), s)).toBe('Math: at the same time each day')
    expect(ruleSentence(rule({ kind: 'same_time', target: { activityIds: ['math', 'pe', 'art'] } }), s))
      .toBe('Math, PE and Art: at the same time each day')
  })

  it('skips ids that are gone, and says "Every lesson" when nothing is left', () => {
    const s = setup()
    expect(ruleSentence(rule({ kind: 'spread', target: { activityIds: ['nope'] }, params: { maxPerDay: 1 } }), s))
      .toBe('Every lesson: at most 1 a day')
  })

  it('never writes an em dash', () => {
    const s = setup()
    for (const kind of RULE_KINDS) {
      expect(ruleSentence(newRule(kind, s, 'x'), s)).not.toMatch(/\u2014/)
    }
  })
})

describe('ruleCardText', () => {
  it("uses the rule's own text, and falls back to the sentence", () => {
    const s = setup()
    expect(ruleCardText(rule({ kind: 'same_time', target: { activityIds: ['math'] }, text: 'Quran first thing' }), s)).toBe('Quran first thing')
    expect(ruleCardText(rule({ kind: 'same_time', target: { activityIds: ['math'] }, text: '  ' }), s)).toBe('Math: at the same time each day')
  })
})

describe('sourceLine', () => {
  it('quotes the text, names the file and page, or gives the reason', () => {
    expect(sourceLine({ quote: 'Quran should be in the morning.' })).toBe('From your text: "Quran should be in the morning."')
    expect(sourceLine({ quote: 'Math 8 a week', file: 'timetable-2025.pdf', page: 1 })).toBe('From: timetable-2025.pdf, page 1: "Math 8 a week"')
    expect(sourceLine({ quote: '', file: 'staff.pdf' })).toBe('From: staff.pdf')
    expect(sourceLine({ quote: '' })).toBe('Added by you')
    expect(sourceLine({ assumed: 'So 8 English lessons fit in 5 days.' })).toBe('Assumed: So 8 English lessons fit in 5 days.')
  })

  it('knows an assumed rule', () => {
    expect(isAssumed(rule({ source: { assumed: 'why' } }))).toBe(true)
    expect(isAssumed(rule({ source: { quote: 'x' } }))).toBe(false)
  })
})

describe('Must and Prefer', () => {
  it('switches between the two', () => {
    expect(toggleStrength(rule({ strength: 'must' })).strength).toBe('prefer')
    expect(toggleStrength(rule({ strength: 'prefer' })).strength).toBe('must')
  })

  it('keeps a spares rule as Must, always', () => {
    const spares = rule({ kind: 'load', params: { maxSparesPerDay: 1 } })
    expect(isAlwaysKept(spares)).toBe(true)
    expect(isAlwaysKept(rule({ kind: 'load', params: { maxPerDay: 4 } }))).toBe(false)
    expect(isAlwaysKept(rule({ kind: 'spread', params: { maxSparesPerDay: 1 } }))).toBe(false)
    expect(toggleStrength(spares).strength).toBe('must')
    expect(toggleStrength({ ...spares, strength: 'prefer' }).strength).toBe('must')
  })

  it('does not change the rule it was given', () => {
    const r = rule({ strength: 'must' })
    toggleStrength(r)
    expect(r.strength).toBe('must')
  })
})

describe('the rule editor helpers', () => {
  it('lists all 8 kinds, each with the targets it can take', () => {
    expect(RULE_KINDS).toEqual(['window', 'availability', 'spread', 'consecutive', 'load', 'same_time', 'order', 'avoid_after'])
    expect(RULE_TARGETS.load).toEqual(['peopleIds', 'groupIds'])
    // Lesson rules can be narrowed by people and places too (the solver's teacherIds and roomIds).
    for (const kind of ['window', 'spread', 'avoid_after', 'same_time', 'order'] as const) {
      expect(RULE_TARGETS[kind]).toEqual(['activityIds', 'groupIds', 'peopleIds', 'placeIds'])
    }
    for (const kind of RULE_KINDS) expect(RULE_TARGETS[kind].length).toBeGreaterThan(0)
  })

  it('starts each kind with workable params from the setup', () => {
    const s = setup()
    const win = newRule('window', s, 'w')
    expect(win).toMatchObject({ id: 'w', kind: 'window', strength: 'must', target: {}, source: { quote: '' } })
    expect(win.params).toEqual({ mode: 'only', windows: [{ startMin: 510, endMin: 590 }] })
    expect(newRule('availability', s, 'a').params).toEqual({ mode: 'never', windows: [{ dayId: 'mon', startMin: 510, endMin: 900 }] })
    expect(newRule('avoid_after', s, 'b').params).toEqual({ breakId: 'recess' })
    expect(newRule('order', s, 'o').params).toEqual({ beforeActivityIds: [] })
  })

  it('finds what is missing before a rule can be saved', () => {
    const s = setup()
    expect(ruleProblem(newRule('same_time', s, 'x'), s)).toBe('needsActivity')
    expect(ruleProblem(rule({ kind: 'order', target: { activityIds: ['pe'] }, params: { beforeActivityIds: [] } }), s)).toBe('needsBefore')
    expect(ruleProblem(rule({ kind: 'avoid_after', params: { breakId: 'gone' } }), s)).toBe('needsBreak')
    expect(ruleProblem(rule({ kind: 'window', params: { mode: 'only', windows: [] } }), s)).toBe('needsWindow')
    expect(ruleProblem(rule({ kind: 'window', params: { mode: 'only', windows: [{ startMin: 600, endMin: 600 }] } }), s)).toBe('badWindow')
    expect(ruleProblem(rule({ kind: 'spread', params: {} }), s)).toBe('needsLimit')
    expect(ruleProblem(rule({ kind: 'load', params: {} }), s)).toBe('needsLimit')
    expect(ruleProblem(rule({ kind: 'consecutive', params: { maxInRow: 0 } }), s)).toBe('badNumber')
    expect(ruleProblem(rule({ kind: 'load', params: { maxPerDay: -1 } }), s)).toBe('badLimit')
    for (const kind of ['window', 'availability', 'spread', 'consecutive', 'load', 'avoid_after'] as const) {
      expect(ruleProblem(newRule(kind, s, 'x'), s)).toBeNull()
    }
  })

  it('needs a gap of at least 1 minute, as the scheduler does', () => {
    const s = setup()
    const gap = (breakMinutes: unknown) => rule({ kind: 'consecutive', target: { peopleIds: ['t1'] }, params: { maxInRow: 3, breakMinutes } })
    expect(ruleProblem(gap(0), s)).toBe('badGap')
    expect(ruleProblem(gap(-5), s)).toBe('badGap')
    expect(ruleProblem(gap(2.5), s)).toBe('badGap')
    expect(ruleProblem(gap(1), s)).toBeNull()
    expect(ruleProblem(gap(15), s)).toBeNull()
    expect(ruleProblem(rule({ kind: 'consecutive', params: { maxInRow: 3 } }), s)).toBeNull()
  })

  it('needs every load count to be at least 1 (spares 0 or more), and days a week at most 7', () => {
    const s = setup()
    const load = (params: Record<string, unknown>) => rule({ kind: 'load', target: { peopleIds: ['t1'] }, params })
    // 0 spares a day means no gaps in the day: the scheduler takes it.
    expect(ruleProblem(load({ maxSparesPerDay: 0 }), s)).toBeNull()
    expect(ruleProblem(load({ maxSparesPerDay: -1 }), s)).toBe('badLimit')
    expect(ruleProblem(load({ maxSparesPerDay: 1.5 }), s)).toBe('badLimit')
    expect(ruleProblem(load({ maxPerWeek: 20, maxSparesPerDay: 0 }), s)).toBeNull()
    for (const key of ['maxPerDay', 'maxPerWeek', 'maxDaysPerWeek']) {
      expect(ruleProblem(load({ [key]: 0 }), s)).toBe('badLimit')
      expect(ruleProblem(load({ [key]: 1.5 }), s)).toBe('badLimit')
      expect(ruleProblem(load({ [key]: 1 }), s)).toBeNull()
      // A 0 beside a good limit is still refused: the scheduler would refuse the whole rule.
      expect(ruleProblem(load({ maxPerWeek: 20, [key === 'maxPerWeek' ? 'maxPerDay' : key]: 0 }), s)).toBe('badLimit')
    }
    expect(ruleProblem(load({ maxDaysPerWeek: 7 }), s)).toBeNull()
    expect(ruleProblem(load({ maxDaysPerWeek: 8 }), s)).toBe('badLimit')
  })

  it('changing the kind keeps every target, and the editor shows each one', () => {
    const s = setup()
    const r = rule({ kind: 'window', strength: 'prefer', target: { activityIds: ['math'], groupIds: ['g4'] }, source: { quote: 'q' } })
    const out = withKind(r, 'load', s)
    expect(out).toMatchObject({ id: 'r1', kind: 'load', strength: 'prefer', target: { activityIds: ['math'], groupIds: ['g4'] }, source: { quote: 'q' } })
    expect(out.params).toEqual(newRule('load', s, 'r1').params)
    expect(ruleTargetKeys(out)).toEqual(['peopleIds', 'groupIds', 'activityIds'])
    expect(ruleTargetKeys(rule({ kind: 'load', target: { placeIds: [] } }))).toEqual(['peopleIds', 'groupIds'])
  })

  it('saving an edited rule never widens it', () => {
    const s = setup()
    const read = rule({
      kind: 'window', target: { peopleIds: ['t1'] },
      params: { mode: 'only', windows: [{ startMin: 510, endMin: 685 }] }, source: { quote: 'Test Teacher only teaches mornings' },
    })
    const edited = finishRule({ ...read, params: { mode: 'only', windows: [{ startMin: 510, endMin: 600 }] } }, s)
    expect(edited.target).toEqual({ peopleIds: ['t1'] })
    expect(edited.text).toBe('Lessons with Test Teacher: only from 8:30 to 10:00')
    const odd = finishRule(rule({ kind: 'load', target: { activityIds: ['math'], peopleIds: [] }, params: { maxPerDay: 2 } }), s)
    expect(odd.target).toEqual({ activityIds: ['math'] })
  })

  it('saving a spares limit keeps it Must', () => {
    const s = setup()
    expect(finishRule(rule({ kind: 'load', strength: 'prefer', target: { peopleIds: ['t1'] }, params: { maxSparesPerDay: 1 } }), s).strength).toBe('must')
  })
})

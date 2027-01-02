import { describe, expect, it } from 'vitest'
import {
  candidatesFromOptions, missedLines, optionHeading, planFix, preferencesLine, setupHasData, toScheduleSession,
} from './plannerResults'
import { blankSetup } from './timetable/blank'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'

describe('the option heading', () => {
  it('numbers each option and adds its title', () => {
    expect(optionHeading(0, 'Fewest gaps')).toBe('Option 1: Fewest gaps')
    expect(optionHeading(2)).toBe('Option 3')
    expect(optionHeading(1, '  ')).toBe('Option 2')
    expect(optionHeading(1, 'Fewest gaps', 3)).toBe('Option 2 of 3: Fewest gaps')
    expect(optionHeading(0, null, 3)).toBe('Option 1 of 3')
  })
})

describe('preferences kept', () => {
  it('says how many were kept out of how many', () => {
    expect(preferencesLine({ kept: 8, total: 9, missed: [] })).toBe('8 of 9 preferences kept')
    expect(preferencesLine({ kept: 1, total: 1, missed: [] })).toBe('1 of 1 preference kept')
  })

  it('says nothing when there are no preferences or no numbers', () => {
    expect(preferencesLine({ kept: 0, total: 0, missed: [] })).toBeNull()
    expect(preferencesLine(undefined)).toBeNull()
    expect(preferencesLine({ kept: 'x', total: 3 } as never)).toBeNull()
  })

  it('lists the missed ones in their own words, with how often', () => {
    const prefs = {
      kept: 7, total: 9,
      missed: [{ ruleId: 'r2', text: 'Math: not right after Lunch', count: 1 }, { ruleId: 'r3', count: 3 }],
    }
    expect(missedLines(prefs)).toEqual(['Math: not right after Lunch', 'One of your preferences (missed 3 times)'])
    expect(missedLines(prefs, (id) => (id === 'r3' ? 'Gym: at most 1 a day' : undefined))).toEqual([
      'Math: not right after Lunch', 'Gym: at most 1 a day (missed 3 times)',
    ])
    expect(missedLines(null)).toEqual([])
  })
})

describe('handing options to the planner', () => {
  it('fills in what the planner needs on each session', () => {
    const s = toScheduleSession(mapleSessions()[0])
    expect(s).toMatchObject({ courseId: 'math', courseName: '', roomId: null, pinned: false })
    expect(toScheduleSession({ ...mapleSessions()[2], courseName: 'PE', pinned: true })).toMatchObject({ courseName: 'PE', roomId: 'gym', pinned: true })
  })

  it("keeps every option, and the hand moves of the one being opened", () => {
    const moved = mapleSessions().map((s) => (s.courseId === 'pe' ? { ...s, startMin: 645, endMin: 685 } : s))
    const options = [
      { index: 0, scheduleId: '', title: 'Fewest gaps', sessions: mapleSessions(), metrics: { preferences: { kept: 1, total: 1, missed: [] } } },
      { index: 1, scheduleId: '', title: 'Even days', sessions: mapleSessions() },
    ]
    const out = candidatesFromOptions(options, 1, moved)
    expect(out.map((c) => [c.candidateIndex, c.title])).toEqual([[0, 'Fewest gaps'], [1, 'Even days']])
    expect(out[0].sessions[2].startMin).toBe(605)
    expect(out[1].sessions[2].startMin).toBe(645)
    expect(out[0].metrics?.preferences).toEqual({ kept: 1, total: 1, missed: [] })
    expect(out[1].metrics).toBeUndefined()
  })
})

describe('setupHasData', () => {
  const blank = blankSetup('school', { minutes: 40, startMin: 510, endMin: 900, days: [{ label: 'Monday', iso: 1 }, { label: 'Tuesday', iso: 2 }] })
  const withDays = (days: ReturnType<typeof mapleSetup>['days']) => ({ ...blank, days })

  it('counts school hours that differ from a blank planner, and any break, as data', () => {
    // As a blank planner's GET /setup answers: the template's week, no hours at all, or no days.
    expect(setupHasData(blank, blank)).toBe(false)
    expect(setupHasData(withDays(blank.days.map((d) => ({ ...d, ranges: [] }))), blank)).toBe(false)
    expect(setupHasData(withDays([]), blank)).toBe(false)
    // Hours of its own.
    expect(setupHasData(withDays(blank.days.map((d) => ({ ...d, ranges: [{ startMin: 480, endMin: 930 }] }))), blank)).toBe(true)
    // A break.
    expect(setupHasData(withDays(blank.days.map((d, i) => (i === 0 ? { ...d, breaks: [{ id: 'l', label: 'Lunch', startMin: 690, endMin: 720 }] } : d))), blank)).toBe(true)
    // One day open with no blank twin (Saturday).
    expect(setupHasData(withDays([...blank.days, { id: 'sat', label: 'Saturday', iso: 6, ranges: [{ startMin: 510, endMin: 900 }], breaks: [] }]), blank)).toBe(true)
    // Without a blank to compare with, only days with no hours count as empty.
    expect(setupHasData(blank)).toBe(true)
    expect(setupHasData(withDays([]))).toBe(false)
  })

  it('is false for an empty planner and true once anything is in it', () => {
    expect(setupHasData(null)).toBe(false)
    expect(setupHasData(blank, blank)).toBe(false)
    // A weekday the blank planner has, closed: that is the school's own choice.
    expect(setupHasData(withDays(blank.days.slice(0, 1)), blank)).toBe(true)
    expect(setupHasData(mapleSetup())).toBe(true)
    expect(setupHasData({ ...blankSetup('school', { minutes: 40, startMin: 510, endMin: 900, days: [{ label: 'Monday', iso: 1 }] }), people: [{ id: 't', name: 'Test Teacher' }] })).toBe(true)
  })
})

describe('planFix ("Use this fix" on the schedule page)', () => {
  const fix = [{ op: 'replace' as const, path: '/people/1/name', value: 'Second Teacher' }]

  it('moves the fix from the setup it was explained against onto the planner as it is now', () => {
    const base = mapleSetup()
    // Since then the first teacher was deleted by hand: the second is now first.
    const now = { ...mapleSetup(), people: [mapleSetup().people[1]] }
    const out = planFix(fix, base, now)
    expect(out?.people).toEqual([{ id: 't2', name: 'Second Teacher' }])
  })

  it('gives null when what the fix was about is gone', () => {
    const now = { ...mapleSetup(), people: [mapleSetup().people[0]] }
    expect(planFix(fix, mapleSetup(), now)).toBeNull()
  })

  it('applies to the planner as it is now when an older backend sent no base', () => {
    expect(planFix(fix, undefined, mapleSetup())?.people[1].name).toBe('Second Teacher')
    expect(planFix([{ op: 'replace', path: '/people/9/name', value: 'x' }], undefined, mapleSetup())).toBeNull()
    expect(planFix(fix, { not: 'a setup' }, mapleSetup())?.people[1].name).toBe('Second Teacher')
  })

  it('refuses a patch into the prototype', () => {
    expect(planFix([{ op: 'add', path: '/__proto__/polluted', value: 1 }], mapleSetup(), mapleSetup())).toBeNull()
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

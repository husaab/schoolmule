import { describe, expect, it } from 'vitest'
import {
  applyWeekEdit, cardsTouched, patchFrom, removeActivity, removeBreak, removeDay, removeGroup, removePerson,
  nextDay, removePlace, removeRule, slugId, takenIds, upsert, weekProblem,
} from './edits'
import { applyPatch } from './patch'
import type { SetupRule, TimetableSetup } from './types'
import { mapleSetup } from '@/test/timetableFixtures'

const rule = (id: string, over: Partial<SetupRule>): SetupRule => ({
  id, kind: 'load', strength: 'must', target: {}, params: { maxPerDay: 4 }, source: { quote: '' }, text: '', ...over,
})

const setup = (): TimetableSetup => {
  const s = mapleSetup()
  s.rules = [
    rule('only-t2', { target: { peopleIds: ['t2'] } }),
    rule('both', { target: { peopleIds: ['t1', 't2'] } }),
    rule('g4-only', { target: { groupIds: ['g4'] } }),
    rule('math-only', { kind: 'spread', target: { activityIds: ['math'] }, params: { maxPerDay: 1 } }),
    rule('gym-only', { kind: 'consecutive', target: { placeIds: ['gym'] }, params: { maxInRow: 2 } }),
    rule('everyone', { kind: 'consecutive', target: {}, params: { maxInRow: 3 } }),
    rule('pe-after-math', { kind: 'order', target: { activityIds: ['pe'] }, params: { beforeActivityIds: ['math'] } }),
    rule('tue-off', { kind: 'availability', target: { peopleIds: ['t1'] }, params: { mode: 'never', windows: [{ dayId: 'tue', startMin: 510, endMin: 900 }] } }),
    rule('mornings', { kind: 'window', target: { activityIds: ['pe'] }, params: { mode: 'only', windows: [{ dayId: 'mon', startMin: 510, endMin: 685 }, { dayId: 'tue', startMin: 510, endMin: 685 }] } }),
    rule('every-day', { kind: 'window', target: { activityIds: ['pe'] }, params: { mode: 'never', windows: [{ startMin: 805, endMin: 900 }] } }),
    rule('not-after-lunch', { kind: 'avoid_after', target: { activityIds: ['pe'] }, params: { breakId: 'lunch' } }),
  ]
  s.pairings = { mode: 'round_robin', groupIds: ['g4', 'g5'], perPair: 1, minutes: 40, placeIds: ['gym'], name: 'Game', peopleIds: ['t1', 't2'] }
  return s
}

const ruleIds = (s: TimetableSetup) => s.rules.map((r) => r.id)

describe('cardsTouched', () => {
  it('names the cards a patch changed, in page order', () => {
    expect(cardsTouched([{ op: 'add', path: '/rules/-', value: {} }, { op: 'replace', path: '/people/0/name', value: 'x' }]))
      .toEqual(['people', 'rules'])
    expect(cardsTouched([{ op: 'replace', path: '/days/0/breaks/1/endMin', value: 1 }])).toEqual(['week'])
    expect(cardsTouched([{ op: 'replace', path: '/defaultMinutes', value: 45 }])).toEqual(['week'])
    expect(cardsTouched([{ op: 'replace', path: '/activities/0/perWeek', value: 3 }, { op: 'add', path: '/pairings', value: {} }])).toEqual(['lessons'])
    expect(cardsTouched([{ op: 'add', path: '/places/-', value: {} }, { op: 'remove', path: '/groups/1' }])).toEqual(['people'])
    expect(cardsTouched([{ op: 'replace', path: '/template', value: 'camp' }])).toEqual([])
    expect(cardsTouched([])).toEqual([])
  })
})

describe('patchFrom', () => {
  it('replaces only the parts that changed, and applies back to the same setup', () => {
    const prev = setup()
    const next = { ...prev, defaultMinutes: 45, people: [...prev.people, { id: 't3', name: 'New Teacher' }] }
    const patch = patchFrom(prev, next)
    expect(patch.map((p) => p.path).sort()).toEqual(['/defaultMinutes', '/people'])
    expect(applyPatch(prev, patch)).toEqual(next)
  })

  it('adds and removes optional parts, and is empty when nothing changed', () => {
    const prev = mapleSetup()
    expect(patchFrom(prev, mapleSetup())).toEqual([])
    const withPairings = setup()
    expect(patchFrom(prev, { ...prev, pairings: withPairings.pairings })).toEqual([{ op: 'add', path: '/pairings', value: withPairings.pairings }])
    const { pairings: _gone, ...without } = withPairings
    void _gone
    expect(patchFrom(withPairings, without as TimetableSetup).find((p) => p.path === '/pairings')).toEqual({ op: 'remove', path: '/pairings' })
  })
})

describe('slugId', () => {
  it('makes a readable id that is not taken', () => {
    expect(slugId("Mr. O'Neil", new Set())).toBe('mr-o-neil')
    expect(slugId("Mr. O'Neil", new Set(['mr-o-neil']))).toBe('mr-o-neil-2')
    expect(slugId("Mr. O'Neil", new Set(['mr-o-neil', 'mr-o-neil-2']))).toBe('mr-o-neil-3')
    expect(slugId('Élodie Brûlé', new Set())).toBe('elodie-brule')
    expect(slugId('!!!', new Set())).toBe('item')
    expect(slugId('', new Set(['rule']), 'rule')).toBe('rule-2')
  })

  it('knows every id in the setup', () => {
    const ids = takenIds(setup())
    for (const id of ['mon', 'recess', 'g4', 't1', 'gym', 'math', 'only-t2']) expect(ids.has(id)).toBe(true)
  })
})

describe('deleting keeps the setup whole', () => {
  it('a person: off their lessons, and rules only about them go too', () => {
    const before = setup()
    const s = removePerson(before, 't2')
    expect(s.people.map((p) => p.id)).toEqual(['t1'])
    expect(s.activities.find((a) => a.id === 'pe')?.peopleIds).toEqual([])
    expect(ruleIds(s)).not.toContain('only-t2')
    expect(s.rules.find((r) => r.id === 'both')?.target.peopleIds).toEqual(['t1'])
    expect(ruleIds(s)).toContain('everyone')
    expect(s.pairings?.peopleIds).toEqual(['t1'])
    expect(before.people).toHaveLength(2)
  })

  it('a group: lessons only for it go, shared lessons stay for the rest', () => {
    const s0 = setup()
    s0.days[0] = {
      ...s0.days[0],
      breaks: [...s0.days[0].breaks, { id: 'g4-snack', label: 'Snack', startMin: 640, endMin: 650, groupIds: ['g4'] }, { id: 'shared', label: 'Assembly', startMin: 860, endMin: 870, groupIds: ['g4', 'g5'] }],
    }
    const s = removeGroup(s0, 'g4')
    expect(s.groups.map((g) => g.id)).toEqual(['g5'])
    expect(s.activities.map((a) => a.id)).toEqual(['pe'])
    expect(s.activities[0].groupIds).toEqual(['g5'])
    expect(ruleIds(s)).not.toContain('g4-only')
    expect(ruleIds(s)).not.toContain('math-only')
    expect(ruleIds(s)).not.toContain('pe-after-math')
    expect(s.days[0].breaks.map((b) => b.id)).not.toContain('g4-snack')
    expect(s.days[0].breaks.find((b) => b.id === 'shared')?.groupIds).toEqual(['g5'])
    expect(s.pairings?.groupIds).toEqual(['g5'])
  })

  it('a place: lessons lose the room, rules only about it go', () => {
    const s = removePlace(setup(), 'gym')
    expect(s.places).toEqual([])
    expect('placeId' in (s.activities.find((a) => a.id === 'pe') ?? {})).toBe(false)
    expect(ruleIds(s)).not.toContain('gym-only')
    expect(s.pairings?.placeIds).toEqual([])
  })

  it('a lesson: rules about it go, and so does an order with nothing before', () => {
    const s = removeActivity(setup(), 'math')
    expect(s.activities.map((a) => a.id)).toEqual(['pe'])
    expect(ruleIds(s)).not.toContain('math-only')
    expect(ruleIds(s)).not.toContain('pe-after-math')
  })

  it('a day: its windows go, and a rule left with none goes too', () => {
    const s = removeDay(setup(), 'tue')
    expect(s.days.map((d) => d.id)).toEqual(['mon'])
    expect(ruleIds(s)).not.toContain('tue-off')
    expect(s.rules.find((r) => r.id === 'mornings')?.params.windows).toEqual([{ dayId: 'mon', startMin: 510, endMin: 685 }])
    expect(s.rules.find((r) => r.id === 'every-day')?.params.windows).toEqual([{ startMin: 805, endMin: 900 }])
  })

  it('a break: only from that day, and its rule goes once no day has it', () => {
    const before = setup()
    const once = removeBreak(before, 'mon', 'lunch')
    expect(once.days[0].breaks.map((b) => b.id)).toEqual(['recess', 'pm-recess'])
    expect(once.days[1].breaks.map((b) => b.id)).toEqual(['recess', 'lunch', 'pm-recess'])
    expect(ruleIds(once)).toContain('not-after-lunch')
    const twice = removeBreak(once, 'tue', 'lunch')
    expect(ruleIds(twice)).not.toContain('not-after-lunch')
    expect(before.days[0].breaks).toHaveLength(3)
  })

  it('a rule', () => {
    expect(ruleIds(removeRule(setup(), 'both'))).not.toContain('both')
  })
})

describe('upsert', () => {
  it('replaces by id, or adds to the end', () => {
    const s = setup()
    expect(upsert(s, 'people', { id: 't1', name: 'Renamed' }).people.map((p) => p.name)).toEqual(['Renamed', 'Other Teacher'])
    expect(upsert(s, 'places', { id: 'lab', name: 'Lab' }).places.map((p) => p.id)).toEqual(['gym', 'lab'])
    expect(s.people[0].name).toBe('Test Teacher')
  })
})

describe('editing the week', () => {
  it('saves the days and length, and tidies rules for what was taken out', () => {
    const s0 = setup()
    const days = [{ ...s0.days[0], breaks: s0.days[0].breaks.filter((b) => b.id !== 'lunch') }]
    const s = applyWeekEdit(s0, days, 45)
    expect(s.defaultMinutes).toBe(45)
    expect(s.days).toEqual(days)
    expect(ruleIds(s)).not.toContain('tue-off')
    expect(ruleIds(s)).not.toContain('not-after-lunch')
  })

  it('finds what would make a week unusable', () => {
    const s = mapleSetup()
    expect(weekProblem([], 'school')).toBe('noDays')
    expect(weekProblem([{ ...s.days[0], label: ' ' }], 'camp')).toBe('noLabel')
    expect(weekProblem([{ ...s.days[0], ranges: [{ startMin: 600, endMin: 600 }] }], 'school')).toBe('badRange')
    expect(weekProblem([{ ...s.days[0], breaks: [{ id: 'b', label: 'Lunch', startMin: 700, endMin: 690 }] }], 'school')).toBe('badBreak')
    expect(weekProblem([{ ...s.days[0], breaks: [{ id: 'b', label: ' ', startMin: 690, endMin: 700 }] }], 'school')).toBe('noLabel')
    expect(weekProblem([s.days[0], { ...s.days[1], iso: 1 }], 'school')).toBe('sameDay')
    const eight = Array.from({ length: 8 }, (_, i) => ({ ...s.days[0], id: `d${i}`, label: `Day ${i + 1}`, iso: i + 1 }))
    expect(weekProblem(eight, 'event')).toBe('tooManyDays')
    expect(weekProblem(s.days, 'school')).toBeNull()
  })

  it('keeps day numbers and names unique in every template', () => {
    const s = mapleSetup()
    const day = (id: string, label: string, iso: number) => ({ ...s.days[0], id, label, iso })
    expect(weekProblem([day('d1', 'Day 1', 2), day('d2', 'Day 2', 2)], 'event')).toBe('sameDay')
    expect(weekProblem([day('d1', 'Day 1', 1), day('d2', 'day 1 ', 2)], 'camp')).toBe('sameName')
    expect(weekProblem([day('d1', 'Day 1', 1), day('d2', 'Day 2', 2)], 'event')).toBeNull()
  })
})

describe('nextDay', () => {
  const s = mapleSetup()
  const day = (label: string, iso: number) => ({ ...s.days[0], id: label, label, iso })
  const dayN = (n: number) => `Day ${n}`
  const weekday = (iso: number) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][iso - 1]

  it('gives a free day number and a name nobody has, after Day 1 was removed', () => {
    expect(nextDay([day('Day 2', 2)], 'event', dayN, weekday)).toEqual({ iso: 1, label: 'Day 3' })
    expect(nextDay([day('Day 1', 1), day('Day 2', 2)], 'event', dayN, weekday)).toEqual({ iso: 3, label: 'Day 3' })
    expect(nextDay([day('Saturday', 6), day('Sunday', 7)], 'league', dayN, weekday)).toEqual({ iso: 1, label: 'Day 3' })
  })

  it('takes the next weekday for a school', () => {
    expect(nextDay([day('Monday', 1), day('Wednesday', 3)], 'school', dayN, weekday)).toEqual({ iso: 2, label: 'Tuesday' })
  })

  it('stops at seven days', () => {
    const week = [1, 2, 3, 4, 5, 6, 7].map((n) => day(`Day ${n}`, n))
    expect(nextDay(week, 'camp', dayN, weekday)).toBeNull()
  })

  it('every day it adds passes the week check', () => {
    let days = [day('Day 2', 2)]
    for (let i = 0; i < 6; i += 1) {
      const next = nextDay(days, 'event', dayN, weekday)
      expect(next).not.toBeNull()
      days = [...days, day(next!.label, next!.iso)]
      expect(weekProblem(days, 'event')).toBeNull()
    }
  })
})

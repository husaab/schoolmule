import { describe, expect, it } from 'vitest'
import { breakChips, dayGroups, lessonsGrid, personSummary, weekLessonCount } from './checkView'
import type { SetupDay, TimetableSetup } from './types'
import { mapleSetup } from '@/test/timetableFixtures'

const day = (id: string, label: string, iso: number, endMin = 900, breaks: SetupDay['breaks'] = []): SetupDay => ({
  id, label, iso, ranges: [{ startMin: 510, endMin }], breaks,
})

const recess = { id: 'recess', label: 'Recess', startMin: 590, endMin: 605 }
const dhuhr = { id: 'dhuhr', label: 'Dhuhr', startMin: 765, endMin: 780 }

describe('dayGroups', () => {
  it('puts days of the same shape together, like the mockup', () => {
    const days = [
      day('mon', 'Monday', 1, 900, [recess, dhuhr]), day('tue', 'Tuesday', 2, 900, [recess, dhuhr]),
      day('wed', 'Wednesday', 3, 900, [recess, dhuhr]), day('thu', 'Thursday', 4, 900, [recess, dhuhr]),
      day('fri', 'Friday', 5, 725, [recess]),
    ]
    expect(dayGroups(days).map((g) => [g.label, g.hours, g.days.length])).toEqual([
      ['Monday to Thursday', '8:30 to 3:00', 4],
      ['Friday', '8:30 to 12:05', 1],
    ])
  })

  it('says "and" for two days in a row, and lists days that are apart', () => {
    expect(dayGroups([day('mon', 'Monday', 1), day('tue', 'Tuesday', 2)])[0].label).toBe('Monday and Tuesday')
    const apart = dayGroups([day('mon', 'Monday', 1), day('tue', 'Tuesday', 2, 725), day('wed', 'Wednesday', 3), day('fri', 'Friday', 5)])
    expect(apart.map((g) => g.label)).toEqual(['Monday, Wednesday and Friday', 'Tuesday'])
  })

  it('says when a day has no hours yet', () => {
    expect(dayGroups([{ ...day('mon', 'Monday', 1), ranges: [] }])[0].hours).toBe('')
  })
})

describe('breakChips', () => {
  it('names each break once, with the days when it is not every day', () => {
    const days = [day('mon', 'Monday', 1, 900, [recess, dhuhr]), day('tue', 'Tuesday', 2, 900, [recess, dhuhr]), day('fri', 'Friday', 5, 725, [recess])]
    expect(breakChips(days).map((c) => c.text)).toEqual(['Recess 9:50 to 10:05', 'Dhuhr 12:45 to 1:00, Monday and Tuesday'])
  })
})

describe('weekLessonCount', () => {
  it('counts the lesson slots across the week', () => {
    expect(weekLessonCount(mapleSetup())).toBe(16)
  })
})

describe('lessonsGrid', () => {
  it('is classes by subjects, with combined lessons marked and totals', () => {
    const grid = lessonsGrid(mapleSetup())
    expect(grid.columns).toEqual(['Math', 'PE'])
    expect(grid.rows.map((r) => r.group.name)).toEqual(['Grade 4', 'Grade 5'])
    expect(grid.rows[0].cells.get('Math')).toEqual({ count: 2, activityIds: ['math'], together: false, split: false })
    expect(grid.rows[0].cells.get('PE')).toEqual({ count: 1, activityIds: ['pe'], together: true, split: false })
    expect(grid.rows[0].total).toBe(3)
    expect(grid.rows[1].cells.get('Math')).toBeUndefined()
    expect(grid.rows[1].total).toBe(1)
  })

  it('adds up two lessons of the same name in one class, and marks a split class', () => {
    const s: TimetableSetup = mapleSetup()
    s.activities.push({ id: 'pe-girls', name: 'PE', groupIds: ['g5'], peopleIds: ['t1'], perWeek: 1, parallelGroup: 'split' })
    const grid = lessonsGrid(s)
    expect(grid.rows[1].cells.get('PE')).toEqual({ count: 2, activityIds: ['pe', 'pe-girls'], together: true, split: true })
  })

  it('takes any name, even one an object already has', () => {
    const s: TimetableSetup = mapleSetup()
    s.activities = [{ id: 'odd', name: 'constructor', groupIds: ['g4'], peopleIds: [], perWeek: 2 }]
    expect(lessonsGrid(s).rows[0].cells.get('constructor')?.count).toBe(2)
  })
})

describe('personSummary', () => {
  it('says what they teach and to whom', () => {
    const s = mapleSetup()
    expect(personSummary(s.people[0], s, 'Classes')).toBe('Math, Grade 4')
    expect(personSummary(s.people[1], s, 'Classes')).toBe('PE, all classes')
  })

  it('adds their role and limits, and is empty with no lessons', () => {
    const s = mapleSetup()
    s.people.push({ id: 't3', name: 'Third Teacher', role: 'Homeroom', maxPerDay: 5 })
    s.activities.push({ id: 'art', name: 'Art', groupIds: ['g4'], peopleIds: ['t3'], perWeek: 1 })
    expect(personSummary(s.people[2], s, 'Classes')).toBe('Homeroom · Art, Grade 4 · at most 5 a day')
    expect(personSummary({ id: 'x', name: 'Nobody' }, s, 'Classes')).toBe('')
  })

  it('counts many classes instead of naming them all', () => {
    const s = mapleSetup()
    s.groups = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].map((id) => ({ id, name: `Grade ${id.slice(1)}` }))
    s.activities = [{ id: 'fr', name: 'French', groupIds: ['g1', 'g2', 'g3', 'g4'], peopleIds: ['t1'], perWeek: 3 }]
    expect(personSummary(s.people[0], s, 'Classes')).toBe('French, 4 classes')
  })
})

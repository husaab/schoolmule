import { describe, expect, it } from 'vitest'
import { dayRibbon } from './ribbon'
import { mapleSetup } from '@/test/timetableFixtures'

describe('dayRibbon', () => {
  it("gives the mockup's Monday: 8 lessons, 3 breaks, 390 minutes", () => {
    const setup = mapleSetup()
    const ribbon = dayRibbon(setup.days[0], setup.defaultMinutes)
    expect(ribbon.filter((r) => r.kind === 'lesson')).toHaveLength(8)
    expect(ribbon.filter((r) => r.kind === 'break')).toHaveLength(3)
    expect(ribbon.reduce((n, r) => n + r.minutes, 0)).toBe(390)
    expect(ribbon.map((r) => r.label)).toEqual([
      'Lesson 1', 'Lesson 2', 'Recess', 'Lesson 3', 'Lesson 4', 'Lunch',
      'Lesson 5', 'Lesson 6', 'Afternoon recess', 'Lesson 7', 'Lesson 8',
    ])
  })

  it('shows time too short for a lesson as free time', () => {
    const ribbon = dayRibbon({ ranges: [{ startMin: 540, endMin: 600 }], breaks: [] }, 40)
    expect(ribbon).toEqual([
      { kind: 'lesson', label: 'Lesson 1', minutes: 40 },
      { kind: 'break', label: 'Free time', minutes: 20 },
    ])
  })

  it('is empty for a day with no hours', () => {
    expect(dayRibbon({ ranges: [], breaks: [] }, 40)).toEqual([])
  })
})

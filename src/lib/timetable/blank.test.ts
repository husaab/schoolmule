import { describe, expect, it } from 'vitest'
import { blankReadResult, blankSetup } from './blank'

const weekdays = {
  minutes: 40,
  startMin: 510,
  endMin: 900,
  days: [
    { label: 'Monday', iso: 1 }, { label: 'Tuesday', iso: 2 }, { label: 'Wednesday', iso: 3 },
    { label: 'Thursday', iso: 4 }, { label: 'Friday', iso: 5 },
  ],
}

describe('blankSetup', () => {
  it("has the template's days and hours, and nothing else yet", () => {
    const s = blankSetup('school', weekdays)
    expect(s).toMatchObject({ version: 1, template: 'school', defaultMinutes: 40, groups: [], people: [], places: [], activities: [], rules: [] })
    expect(s.days.map((d) => [d.id, d.label, d.iso])).toEqual([
      ['monday', 'Monday', 1], ['tuesday', 'Tuesday', 2], ['wednesday', 'Wednesday', 3], ['thursday', 'Thursday', 4], ['friday', 'Friday', 5],
    ])
    for (const d of s.days) {
      expect(d.ranges).toEqual([{ startMin: 510, endMin: 900 }])
      expect(d.breaks).toEqual([])
    }
  })

  it('gives each day its own id and its own lists', () => {
    const s = blankSetup('event', { minutes: 45, startMin: 540, endMin: 1020, days: [{ label: 'Day', iso: 1 }, { label: 'Day', iso: 2 }] })
    expect(s.days.map((d) => d.id)).toEqual(['day', 'day-2'])
    expect(s.days[0].ranges).not.toBe(s.days[1].ranges)
    expect(s.days[0].breaks).not.toBe(s.days[1].breaks)
  })
})

describe('blankReadResult', () => {
  it('opens Check with nothing to answer', () => {
    const r = blankReadResult('camp', weekdays)
    expect(r.setup.template).toBe('camp')
    expect(r).toMatchObject({ questions: [], assumptions: [], unhandled: [], quickCheck: { fits: true, items: [] }, summary: '' })
  })
})

import { describe, expect, it } from 'vitest'
import { activityQuery, byDay, changeWords, changesLabel, changesLeftOut, dayHeading, valueWords } from './activityLog'

describe('the activity log', () => {
  it('asks only for the filters that are set', () => {
    expect(activityQuery({ kind: 'marks', person: '', from: '2027-01-02', failed: false, before: null })).toBe('?kind=marks&from=2027-01-02')
    expect(activityQuery({ failed: true, q: 'Ada & Omar' })).toBe('?failed=1&q=Ada+%26+Omar')
    expect(activityQuery({ q: '' })).toBe('')
  })

  it('puts rows under their days, in the order they came', () => {
    const rows = [{ day: '2027-01-02', n: 1 }, { day: '2027-01-02', n: 2 }, { day: '2026-12-30', n: 3 }]
    expect(byDay(rows).map((d) => [d.day, d.rows.map((r) => r.n)])).toEqual([['2027-01-02', [1, 2]], ['2026-12-30', [3]]])
    expect(byDay([])).toEqual([])
  })

  it('names a day', () => {
    expect(dayHeading('2027-01-02', '2027-01-02')).toBe('Today')
    expect(dayHeading('2027-01-01', '2027-01-02')).toBe('Yesterday')
    expect(dayHeading('2026-12-31', '2027-01-01')).toBe('Yesterday')
    expect(dayHeading('2026-12-31', '2027-01-02')).toBe('Thursday, December 31, 2026')
  })

  it('says a change, and never a value that is private', () => {
    expect(changeWords({ label: 'Adam Sample · Quiz 1', before: null, after: '28' })).toBe('Adam Sample · Quiz 1: blank to 28')
    expect(changeWords({ label: 'Phone', before: null, after: null, changed: true })).toBe('Phone: changed')
    expect(valueWords('0')).toBe('0')
  })

  it('counts what is behind the button and what was cut off', () => {
    expect(changesLabel({ changeCount: 24 }, false)).toBe('Show 24 changes')
    expect(changesLabel({ changeCount: 24 }, true)).toBe('Hide changes')
    expect(changesLeftOut({ changes: Array(300).fill({ label: 'x', before: null, after: '1' }), changeCount: 320 })).toBe(20)
  })
})

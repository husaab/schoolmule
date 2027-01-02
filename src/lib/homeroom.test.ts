import { describe, expect, it } from 'vitest'
import { NO_HOMEROOM, homeroomAction, homeroomPlan, homeroomSaved, replacedHeading } from './homeroom'

const st = (studentId: string, homeroomTeacherId: string | null) => ({ studentId, name: studentId, homeroomTeacherId })
const list = [st('c', 't1'), st('a', null), st('b', 't2'), st('d', 't1')]
const ids = (l: { studentId: string }[]) => l.map((s) => s.studentId)

describe('homeroomPlan', () => {
  it('says who is replaced, who gets one and who stays', () => {
    const p = homeroomPlan(list, 't2')
    expect([ids(p.replaced), ids(p.added), ids(p.same), p.count]).toEqual([['c', 'd'], ['a'], ['b'], 3])
    expect(homeroomAction(p, 't2')).toBe('Assign 3, replacing 2')
  })
  it('No homeroom takes it away from those who have one', () => {
    const p = homeroomPlan(list, NO_HOMEROOM)
    expect([ids(p.replaced), ids(p.added), ids(p.same)]).toEqual([['b', 'c', 'd'], [], ['a']])
    expect(homeroomAction(p, NO_HOMEROOM)).toBe('Remove from 3 students')
  })
  it('nothing chosen, or nothing to change, changes nobody', () => {
    expect(homeroomPlan(list, '').count).toBe(0)
    expect(homeroomAction(homeroomPlan(list, ''), '')).toBe('Assign')
    expect(homeroomAction(homeroomPlan([list[2]], 't2'), 't2')).toBe('Assign')
  })
  it('words', () => {
    expect(homeroomAction(homeroomPlan([list[1]], 't1'), 't1')).toBe('Assign 1 student')
    expect(replacedHeading(1, 't1')).toBe('1 already has a homeroom teacher, who will be replaced')
    expect(replacedHeading(2, NO_HOMEROOM)).toBe('2 students will have no homeroom teacher')
    expect(homeroomSaved(12, 't1', 'Ms. R')).toBe("12 students now in Ms. R's homeroom")
    expect(homeroomSaved(1, NO_HOMEROOM, '')).toBe('Homeroom removed for 1 student')
  })
})

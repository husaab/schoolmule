import { describe, expect, it } from 'vitest'
import type { ClassHealthRow, SnapshotData, SnapshotStudent } from '@/services/types/analytics'
import type { TermPayload } from '@/services/types/term'
import { joinHealth, joinSnapshots, termsNow } from './dashboardTerms'

const term = (termId: string, startDate: string, isActive: boolean, highSchool?: boolean) => ({ termId, name: termId, startDate, isActive, highSchool }) as TermPayload
const names = (terms: TermPayload[]) => termsNow(terms).map((n) => [n.term.termId, n.previous?.termId ?? null])

describe('termsNow', () => {
  it('is the active term and the one before it', () => {
    expect(names([term('T2', '2026-12-01', true), term('T1', '2026-09-01', false)])).toEqual([['T2', 'T1']])
    expect(names([term('T1', '2026-09-01', false)])).toEqual([['T1', null]])
    expect(names([])).toEqual([])
  })

  it('has the high school’s own beside it, each after one of its own', () => {
    const terms = [term('Winter', '2027-02-01', true, true), term('T2', '2026-12-01', true), term('Fall', '2026-09-01', false, true), term('T1', '2026-09-01', false)]
    expect(names(terms)).toEqual([['T2', 'T1'], ['Winter', 'Fall']])
  })

  it('is one in a school with only high school terms', () => {
    expect(names([term('Fall', '2026-09-01', true, true)])).toEqual([['Fall', null]])
  })
})

describe('joining the two terms', () => {
  const student = (studentId: string, gradeLevel: string, overallAvg: number | null) => ({ studentId, gradeLevel, overallAvg }) as SnapshotStudent
  const snapshot = (...students: SnapshotStudent[]) => ({ termId: 't', students }) as SnapshotData

  it('keeps every class, once', () => {
    const health = (...ids: string[]) => ({ termId: 't', engine: {} as never, scope: 'mine' as const, classes: ids.map((classId) => ({ classId }) as ClassHealthRow) })
    expect(joinHealth(health('a', 'c'), health('b', 'c')).classes.map((c) => c.classId)).toEqual(['a', 'b', 'c'])
  })

  it('takes each student from their own grade’s term, once', () => {
    const main = snapshot(student('five', '5', 70), student('ten', '10', null), student('eleven', '11', 64))
    const high = snapshot(student('five', '5', null), student('ten', '10', 81), student('eleven', '11', null), student('new', '9', 55))
    expect(joinSnapshots(main, high).students.map((s) => [s.studentId, s.overallAvg])).toEqual([['five', 70], ['ten', 81], ['eleven', 64], ['new', 55]])
  })
})

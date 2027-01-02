import { describe, expect, it } from 'vitest'
import type { MarkSheetStudent, ReportingPeriod } from '@/services/types/highSchool'
import { attendanceWords, correctionInput, currentPeriod, entryInput, entryOf, markProblem, periodProblem, periodRoles, roleForClass, sameEntry } from './courseMarks'

const skills = { responsibility: 'G', organization: 'G', independentWork: 'S', collaboration: 'E', initiative: 'G', selfRegulation: 'N' } as const
const student = (o: Partial<MarkSheetStudent> = {}): MarkSheetStudent => ({
  attemptId: 'a1', studentId: 's1', name: 'Test Student', grade: '9', resultId: 'r1', calculated: 78.4, mark: 78, typed: false, markCode: null,
  skills, comment: 'Works with care.', esl: false, iep: false, waitingFor: [], attendance: { missed: 0, total: 0, late: 0 }, late: false, ...o,
})
const period = (o: Partial<ReportingPeriod> = {}): ReportingPeriod => ({
  periodId: 'p1', termId: 't1', termName: 'Semester 1', name: 'Semester 1 Final', startsOn: '2026-09-01', endsOn: '2027-01-31', issuedOn: '2027-02-07',
  semesterRole: 'final', fullYearRole: 'interim', sheets: 0, locked: 0, ...o,
})

describe('a student’s entry', () => {
  it('leaves the mark blank while it follows the gradebook', () => {
    expect(entryOf(student()).mark).toBe('')
    expect(entryOf(student({ typed: true, mark: 80 })).mark).toBe('80')
    expect(entryOf(student({ typed: true, mark: null, markCode: 'I' })).mark).toBe('I')
  })
  it('sends null for a blank mark, and I as its own code', () => {
    const entry = entryOf(student())
    expect(entryInput('a1', entry)).toEqual({ attemptId: 'a1', mark: null, skills, comment: 'Works with care.', esl: false, iep: false })
    expect(entryInput('a1', { ...entry, mark: ' i ' })).toMatchObject({ markCode: 'I' })
    expect(entryInput('a1', { ...entry, mark: '0' })).toMatchObject({ mark: 0 })
  })
  it('takes whole numbers to 100, or I', () => {
    expect(['', '0', '100', 'i'].map(markProblem)).toEqual([null, null, null, null])
    expect(['101', '7.5', '-1', 'A'].every((m) => markProblem(m))).toBe(true)
  })
  it('sends only what a correction changes', () => {
    const before = entryOf(student({ typed: true, mark: 48 }))
    expect(correctionInput(before, { ...before, comment: `${before.comment} ` })).toBeNull()
    expect(correctionInput(before, { ...before, mark: '52' })).toEqual({ mark: 52 })
    expect(correctionInput(before, { ...before, skills: { ...skills, initiative: 'E' } })).toEqual({ skills: { initiative: 'E' } })
    expect(sameEntry(before, { ...before, mark: '52' })).toBe(false)
  })
  it('words the attendance', () => {
    expect([{ missed: 0, total: 0, late: 0 }, { missed: 3, total: 40, late: 0 }, { missed: 1, total: 40, late: 2 }, { missed: 1, total: 40, late: 5 }].map(attendanceWords))
      .toEqual(['No attendance taken', 'Missed 3 of 40', 'Missed 1 of 40, late twice', 'Missed 1 of 40, late 5 times'])
  })
})

describe('reporting periods', () => {
  it('says what a period is for', () => {
    expect(periodRoles(period())).toBe('Semester courses: final mark. Full-year courses: interim report.')
    expect(periodRoles(period({ fullYearRole: 'none' }))).toBe('Semester courses: final mark.')
  })
  it('reports a semester class in its own term only, and a full-year class in all', () => {
    const course = { courseId: 'c1', code: 'ENL1W', title: 'English', creditValue: 1 }
    const cls = (termId: string, span: 'semester' | 'full_year') => ({ termId, course: { ...course, span } })
    expect([roleForClass(period(), cls('t1', 'semester')), roleForClass(period(), cls('t2', 'semester')), roleForClass(period(), cls('t2', 'full_year')), roleForClass(period(), { termId: 't1' })])
      .toEqual(['final', 'none', 'interim', 'none'])
  })
  it('opens on the one being worked on', () => {
    const list = [period({ periodId: 'a', issuedOn: '2026-11-20' }), period({ periodId: 'b' })]
    expect([currentPeriod(list, '2026-11-20')?.periodId, currentPeriod(list, '2026-11-21')?.periodId, currentPeriod(list, '2027-06-01')?.periodId, currentPeriod([], '2027-06-01')]).toEqual(['a', 'b', 'b', null])
  })
  it('checks the form', () => {
    expect(periodProblem(period())).toBeNull()
    expect(periodProblem(period({ endsOn: '2026-08-01' }))).toBe('The last day is before the first.')
    expect(periodProblem(period({ semesterRole: 'none', fullYearRole: 'none' }))).toContain('It has to report on')
  })
})

import { describe, expect, it } from 'vitest'
import type { AbsenceReport, FamilyReport } from '@/services/types/attendance'
import { daysWords, draftProblem, emptyReport, kindWords, readyReport, reportLine, reportedMarks, reportsByStudent, timeWords, toldAbout } from './absenceReports'

const report = (patch: Partial<AbsenceReport>): AbsenceReport => ({
  reportId: 'x', studentId: 's1', studentName: 'Yara Sample', grade: '4', kind: 'absent', from: '2027-01-08', to: '2027-01-08', time: null,
  reasonId: null, reason: null, excused: null, note: null, by: 'Mona Sample', byStaff: false, createdAt: '2027-01-07T12:00:00Z', ...patch,
})

describe('words', () => {
  it('says times and days', () => {
    expect(['00:05', '09:30', '12:00', '13:05'].map(timeWords)).toEqual(['12:05 a.m.', '9:30 a.m.', '12:00 p.m.', '1:05 p.m.'])
    expect(daysWords('2027-01-08', '2027-01-08')).toBe('Friday, January 8')
    expect(daysWords('2027-01-08', '2027-01-12')).toBe('January 8 to 12')
    expect(daysWords('2027-01-29', '2027-02-02')).toBe('January 29 to February 2')
  })

  it('says what was reported, and by whom', () => {
    expect(reportLine(report({ reason: 'Sick' }))).toBe('Family reported: Absent, Sick')
    expect(reportLine(report({ kind: 'early', time: '14:00', byStaff: true }))).toBe('Told to the office: Leaving at 2:00 p.m.')
    expect([kindWords({ kind: 'late', time: '10:30' }), kindWords({ kind: 'late', time: null })]).toEqual(['Coming in at 10:30 a.m.', 'Coming late'])
  })
})

describe('what a roll makes of reports', () => {
  it('takes the newest of two, and nothing from leaving early', () => {
    const all = [
      report({ reportId: 'b', kind: 'late', time: '11:00', createdAt: '2027-01-08T12:00:00Z' }),
      report({ reportId: 'a', reasonId: 'r1' }),
      report({ reportId: 'c', kind: 'early', time: '14:00', createdAt: '2027-01-08T13:00:00Z' }),
      report({ reportId: 'd', studentId: 's2', reasonId: 'r1' }),
      report({ reportId: 'e', studentId: 's3', kind: 'early', time: '14:00' }),
    ]
    expect(reportsByStudent(all).s1.map((r) => r.reportId)).toEqual(['a', 'b', 'c'])
    expect(reportedMarks(all)).toEqual({ s1: { status: 'LATE', reasonId: null }, s2: { status: 'ABSENT', reasonId: 'r1' } })
  })
})

describe('what was told about a day', () => {
  it('finds the child’s report that covers it; leaving early explains nothing', () => {
    const family = (patch: Partial<AbsenceReport>): FamilyReport => ({ ...report(patch), mine: true })
    const all = [family({ reportId: 'early', kind: 'early', time: '14:00' }), family({ reportId: 'away', from: '2027-01-11', to: '2027-01-13' })]
    expect(toldAbout(all, 's1', '2027-01-08')).toBeUndefined()
    expect(toldAbout(all, 's1', '2027-01-12')?.reportId).toBe('away')
    expect(toldAbout(all, 's2', '2027-01-12')).toBeUndefined()
  })
})

describe('writing a report', () => {
  const draft = emptyReport('2027-01-08')
  it('sends only what belongs to the kind', () => {
    expect(readyReport({ ...draft, to: '2027-01-10', time: '10:00', note: '  ' })).toEqual({ ...draft, to: '2027-01-10' })
    expect(readyReport({ ...draft, kind: 'late', to: '2027-01-10', time: '', note: ' Dentist ' })).toMatchObject({ to: '2027-01-08', time: null, note: 'Dentist' })
    expect(readyReport({ ...draft, to: '' }).to).toBe('2027-01-08')
  })
  it('says what is missing', () => {
    expect(draftProblem(draft)).toBeNull()
    expect(draftProblem(draft, { needsReason: true })).toBe('Pick a reason.')
    expect(draftProblem({ ...draft, kind: 'late' }, { needsReason: true })).toBeNull()
    expect(draftProblem({ ...draft, kind: 'early' })).toMatch(/picked up/)
    expect(draftProblem({ ...draft, to: '2027-01-07' })).toMatch(/before the first/)
    expect(draftProblem({ ...draft, from: '' })).toBe('Pick the day.')
  })
})

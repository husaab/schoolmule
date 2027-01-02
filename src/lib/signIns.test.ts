import { describe, expect, it } from 'vitest'
import type { AbsenceReport, SignIn } from '@/services/types/attendance'
import { entryWords, expectedOf, isArrival, markNow, notableDays, readySignIn, signInLine, signInsByStudent } from './signIns'

const entry = (direction: SignIn['direction'], time: string, studentId = 'yara'): SignIn => ({
  entryId: `${studentId}-${time}`, studentId, studentName: studentId, grade: '4', day: '2027-01-08', direction, time,
  collectedBy: null, reasonId: null, reason: null, excused: null, note: null, by: null, createdAt: '2027-01-08T15:00:00Z',
})
const report = (kind: AbsenceReport['kind'], time: string | null, studentId = 'yara'): AbsenceReport => ({
  reportId: `${studentId}-${kind}-${time}`, studentId, studentName: studentId, grade: '4', kind, from: '2027-01-08', to: '2027-01-08', time,
  reasonId: null, reason: null, excused: null, note: null, by: 'Mona Sample', byStaff: false, createdAt: '2027-01-07T15:00:00Z',
})

describe('the words of a day', () => {
  it('tells arriving from coming back', () => {
    expect(entryWords([entry('in', '09:40'), entry('out', '11:00'), entry('in', '12:30'), entry('out', '15:00')])).toEqual(['Arrived', 'Left', 'Back', 'Left again'])
    // Here since the morning, so nobody signed them in.
    expect(signInLine([entry('out', '11:00'), entry('in', '12:30')])).toBe('Left at 11:00 a.m., back at 12:30 p.m.')
    expect(signInLine([])).toBe('')
  })

  it('puts each child’s entries in order', () => {
    expect(signInsByStudent([entry('in', '12:30'), entry('in', '09:00', 'adam'), entry('out', '11:00')])).toMatchObject({ yara: [{ time: '11:00' }, { time: '12:30' }], adam: [{ time: '09:00' }] })
  })
})

describe('the days a parent is shown', () => {
  it('are the absences, the lates and the days with a time, also one nobody marked', () => {
    const times = [{ direction: 'out' as const, time: '11:00' }]
    const days = [{ date: '2026-10-05T00:00:00.000Z', status: 'ABSENT' as const }, { date: '2026-10-06', status: 'PRESENT' as const }, { date: '2026-10-07', status: 'PRESENT' as const, times }]
    expect(notableDays({ days, otherTimes: [{ date: '2026-10-08', times }] }).map((d) => [d.date, d.status])).toEqual([['2026-10-08', null], ['2026-10-07', 'PRESENT'], ['2026-10-05', 'ABSENT']])
    expect(notableDays({ days: [] })).toEqual([])
  })
})

describe('who is still expected', () => {
  const names = (reports: AbsenceReport[], entries: SignIn[] = []) => expectedOf(reports, entries).map((e) => `${e.report.studentName} ${e.direction}`)

  it('is every late arrival and early pickup that was reported, by time, and no absence', () => {
    expect(names([report('early', '14:00'), report('absent', null, 'noor'), report('late', '10:30', 'adam')])).toEqual(['adam in', 'yara out'])
  })

  it('is nobody who came in or left since', () => {
    expect(names([report('late', '10:30')], [entry('in', '10:10')])).toEqual([])
    // Picked up much earlier than they said: still gone.
    expect(names([report('early', '14:00')], [entry('out', '11:30')])).toEqual([])
    expect(names([report('early', '11:00')], [entry('out', '11:05'), entry('in', '12:30')])).toEqual([])
  })

  it('still has the afternoon pickup of a child who was out in the morning', () => {
    expect(names([report('early', '14:00')], [entry('out', '10:00'), entry('in', '11:00')])).toEqual(['yara out'])
  })

  it('names a child once when both guardians said it', () => {
    expect(names([report('late', '10:30'), report('late', null)])).toEqual(['yara in'])
  })
})

describe('the dialog', () => {
  it('offers the Late mark for an arrival, not for coming back or leaving', () => {
    expect([isArrival('in', []), isArrival('in', [entry('out', '11:00')]), isArrival('out', [])]).toEqual([true, false, false])
    expect(markNow('ABSENT')).toBe('General Attendance says Absent now.')
    expect(markNow(null)).toBe('Not marked on General Attendance yet.')
  })

  it('sends who collected them only when they left', () => {
    const draft = { day: '2027-01-08', time: '11:00', collectedBy: ' Mona Sample ', reasonId: null, note: '  ' }
    expect(readySignIn({ ...draft, direction: 'out' })).toMatchObject({ collectedBy: 'Mona Sample', note: null })
    expect(readySignIn({ ...draft, direction: 'in' }).collectedBy).toBeNull()
  })
})

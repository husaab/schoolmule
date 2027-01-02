// src/lib/signIns.ts
// The office's log of a child's day: in, out, and in again. Its words, who is
// still expected, and what the dialog sends. Shared by Arrivals and pickups,
// the rolls, the parent portal and the app. The server decides what is allowed
// (schoolmule-backend services/absences/rules.js). Pure (signIns.test.ts).

import type { AbsenceReport, AttendanceStatus, SignIn, SignInDraft, SignInTime } from '@/services/types/attendance'
import type { AttendanceDay, ChildAttendance } from '@/services/types/parentPortal'
import { timeWords } from './absenceReports'

export const MAX_COLLECTOR = 120

/** "HH:MM" of a clock. */
export const clockOf = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

/** What each entry of one child's day is called, in order: "Arrived", "Left", "Back", "Left again". */
export function entryWords(day: readonly SignInTime[]): string[] {
  return day.map(({ direction }, i) => {
    const before = day.slice(0, i)
    if (direction === 'in') return before.some((e) => e.direction === 'out') ? 'Back' : 'Arrived'
    return before.some((e) => e.direction === 'out') ? 'Left again' : 'Left'
  })
}

/** One line for a roll: "Left at 11:00 a.m., back at 12:30 p.m." Empty for a day with no entries. */
export function signInLine(day: readonly SignInTime[]): string {
  const words = entryWords(day)
  return day.map((e, i) => `${i === 0 ? words[i] : words[i].toLowerCase()} at ${timeWords(e.time)}`).join(', ')
}

/** Each child's entries, in the order of the day. */
export function signInsByStudent(entries: readonly SignIn[]): Record<string, SignIn[]> {
  const byStudent: Record<string, SignIn[]> = {}
  for (const e of [...entries].sort((a, b) => a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt))) (byStudent[e.studentId] ??= []).push(e)
  return byStudent
}

export type NotableDay = Omit<AttendanceDay, 'status'> & { /** Null: nobody marked the child that day. */ status: AttendanceDay['status'] | null }

/** The days a parent is shown in words, newest first: away, late, or signed in or out. */
export const notableDays = ({ days, otherTimes = [] }: Pick<ChildAttendance, 'days' | 'otherTimes'>): NotableDay[] =>
  [...days.filter((d) => d.status !== 'PRESENT' || d.times?.length), ...otherTimes.map((d) => ({ ...d, status: null }))]
    .map((d) => ({ ...d, date: d.date.slice(0, 10) }))
    .sort((a, b) => b.date.localeCompare(a.date))

/** Away or late, so a reason belongs to the day. */
export const wantsReason = (d: NotableDay): boolean => d.status === 'ABSENT' || d.status === 'LATE'

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
/** Leaving this much before the time a family gave still counts as that pickup. */
const EARLY_BY = 60

export interface Expected {
  report: AbsenceReport
  direction: SignIn['direction']
}

/** The late arrivals and early pickups families reported that haven't happened yet, by time. */
export function expectedOf(reports: readonly AbsenceReport[], entries: readonly SignIn[]): Expected[] {
  const days = signInsByStudent(entries)
  const expected: Expected[] = []
  const seen = new Set<string>()
  for (const report of [...reports].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.studentName.localeCompare(b.studentName))) {
    if (report.kind === 'absent') continue
    const day = days[report.studentId] ?? []
    const direction = report.kind === 'late' ? 'in' : 'out'
    const key = `${report.studentId}:${direction}`
    const happened = direction === 'in'
      ? day.length > 0
      : day[day.length - 1]?.direction === 'out' || day.some((e) => e.direction === 'out' && report.time !== null && minutes(e.time) >= minutes(report.time) - EARLY_BY)
    // Two guardians may both have said it.
    if (happened || seen.has(key)) continue
    seen.add(key)
    expected.push({ report, direction })
  }
  return expected
}

/** Whether signing in now is the child's late arrival, which the roll may be told about: not for one who left and came back. */
export const isArrival = (direction: SignIn['direction'], day: readonly SignInTime[]): boolean => direction === 'in' && day.length === 0

/** What General Attendance says now, under the "mark Late" box. */
export const markNow = (status: AttendanceStatus | null): string =>
  status === null ? 'Not marked on General Attendance yet.' : `General Attendance says ${status === 'ABSENT' ? 'Absent' : status === 'LATE' ? 'Late' : 'Present'} now.`

export const draftOfSignIn = ({ day, direction, time, collectedBy, reasonId, note }: SignIn): SignInDraft => ({ day, direction, time, collectedBy, reasonId, note })

/** What is sent: trimmed, and who collected the child only when they left. */
export const readySignIn = (d: SignInDraft): SignInDraft => ({
  ...d,
  collectedBy: d.direction === 'out' ? d.collectedBy?.trim() || null : null,
  note: d.note?.trim() || null,
})

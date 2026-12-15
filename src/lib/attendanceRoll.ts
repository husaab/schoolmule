// src/lib/attendanceRoll.ts
// The rules of taking attendance for a list of students on one day, shared by
// General Attendance and Class Attendance (components/attendance/AttendanceRoll)
// and by the app's AttendanceTaker. A mark is Present, Late or Absent; picking
// the mark a student already has clears it. A save sends only what changed
// since the day was loaded: the new and changed marks, and the students whose
// saved mark was cleared (the server removes those). Pure, unit-tested
// (attendanceRoll.test.ts).
//
// A save on General Attendance also marks each student in their classes that
// day. On a class roll such a mark is labelled as coming from General
// Attendance until the teacher changes it; once changed and saved it is the
// teacher's own.

import type { AttendanceEntry, AttendanceStatus, SavedAttendanceEntry } from '@/services/types/attendance'

/** What is on screen: a student's mark, or null/absent when unmarked. */
export type AttendanceMarks = Record<string, AttendanceStatus | null | undefined>
/** What the server holds for the day. */
export type SavedAttendance = Record<string, AttendanceStatus>

export interface AttendanceChanges {
  /** Marks that are new or differ from what is saved. */
  entries: AttendanceEntry[]
  /** Students whose saved mark was cleared. */
  cleared: string[]
}

export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = ['PRESENT', 'LATE', 'ABSENT']

export const ATTENDANCE_STATUS_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: 'Present',
  LATE: 'Late',
  ABSENT: 'Absent',
}

/** Picks a mark for one student; picking the mark they already have clears it. */
export function toggleMark(marks: AttendanceMarks, studentId: string, status: AttendanceStatus): AttendanceMarks {
  return { ...marks, [studentId]: marks[studentId] === status ? null : status }
}

/** Gives every listed student the same mark and leaves everyone else as they were. */
export function markAll(marks: AttendanceMarks, studentIds: readonly string[], status: AttendanceStatus): AttendanceMarks {
  const next = { ...marks }
  for (const id of studentIds) next[id] = status
  return next
}

/** What a save has to send to turn `saved` into `marks`. */
export function attendanceChanges(marks: AttendanceMarks, saved: SavedAttendance): AttendanceChanges {
  const entries: AttendanceEntry[] = []
  const cleared: string[] = []
  for (const [studentId, status] of Object.entries(marks)) {
    if (status) {
      if (saved[studentId] !== status) entries.push({ studentId, status })
    } else if (saved[studentId]) {
      cleared.push(studentId)
    }
  }
  return { entries, cleared }
}

/** How many students a save would touch. Zero means there is nothing to save. */
export function countChanges(marks: AttendanceMarks, saved: SavedAttendance): number {
  const { entries, cleared } = attendanceChanges(marks, saved)
  return entries.length + cleared.length
}

/** The saved marks of a day as the server lists them, by student. */
export function savedFromEntries(entries: readonly AttendanceEntry[]): SavedAttendance {
  const saved: SavedAttendance = {}
  for (const { studentId, status } of entries) saved[studentId] = status
  return saved
}

/** A day as loaded: its saved marks, and whose saved mark General Attendance put there. */
export interface SavedDay {
  saved: SavedAttendance
  /** Students whose saved mark came from General Attendance (a class roll; none on General Attendance itself). */
  fromGeneral: ReadonlySet<string>
}

/** A day's saved marks as the server lists them. */
export function savedDayFromEntries(entries: readonly SavedAttendanceEntry[]): SavedDay {
  const fromGeneral = new Set<string>()
  for (const { studentId, source } of entries) if (source === 'general') fromGeneral.add(studentId)
  return { saved: savedFromEntries(entries), fromGeneral }
}

/** Whether a student shows the mark General Attendance gave them: until it is changed on screen. */
export function showsGeneralMark(studentId: string, marks: AttendanceMarks, day: SavedDay): boolean {
  return day.fromGeneral.has(studentId) && (marks[studentId] ?? null) === (day.saved[studentId] ?? null)
}

/** Whose saved mark still came from General Attendance once `changes` are saved: a mark saved on the roll is its own. */
export function fromGeneralAfterSave(fromGeneral: ReadonlySet<string>, changes: AttendanceChanges): ReadonlySet<string> {
  const next = new Set(fromGeneral)
  for (const { studentId } of changes.entries) next.delete(studentId)
  for (const studentId of changes.cleared) next.delete(studentId)
  return next
}

/**
 * The marks to show once the day was saved somewhere else (through Muley,
 * beside the roll): what is saved now, with every change the person has made
 * on screen and not saved yet kept as they made it.
 */
export function withSavedElsewhere(marks: AttendanceMarks, saved: SavedAttendance, fresh: SavedAttendance): AttendanceMarks {
  const next: AttendanceMarks = { ...fresh }
  for (const [studentId, status] of Object.entries(marks)) {
    if ((status ?? null) !== (saved[studentId] ?? null)) next[studentId] = status ?? null
  }
  return next
}

/** The saved state once `marks` has been stored: every mark that is set. */
export function savedFrom(marks: AttendanceMarks): SavedAttendance {
  const saved: SavedAttendance = {}
  for (const [studentId, status] of Object.entries(marks)) if (status) saved[studentId] = status
  return saved
}

export interface AttendanceCounts {
  PRESENT: number
  LATE: number
  ABSENT: number
  unmarked: number
}

/** Present, late, absent and unmarked among the listed students. */
export function countMarks(studentIds: readonly string[], marks: AttendanceMarks): AttendanceCounts {
  const counts: AttendanceCounts = { PRESENT: 0, LATE: 0, ABSENT: 0, unmarked: 0 }
  for (const id of studentIds) {
    const status = marks[id]
    if (status) counts[status] += 1
    else counts.unmarked += 1
  }
  return counts
}

// ── Days ────────────────────────────────────────────────────────────────────
// A day is a "yyyy-MM-dd" key in the person's own time zone. Keys are read at
// noon so a day never slips to its neighbour across a time zone or a clock
// change.

const pad = (n: number) => String(n).padStart(2, '0')

/** The "yyyy-MM-dd" key of a date, in local time. */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The local date a day key names (at noon), or null when it is not a real day. */
export function dayFromKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null
  const d = new Date(`${key}T12:00:00`)
  return Number.isNaN(d.getTime()) || dayKey(d) !== key ? null : d
}

export const isDayKey = (key: string): boolean => dayFromKey(key) !== null

/** The day `n` days after `key` (before it when negative). An unreadable key comes back unchanged. */
export function shiftDay(key: string, n: number): string {
  const d = dayFromKey(key)
  if (!d) return key
  d.setDate(d.getDate() + n)
  return dayKey(d)
}

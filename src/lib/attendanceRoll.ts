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
//
// An Absent or Late mark may carry a reason and a staff note (its "detail"),
// kept beside the marks by student. Switching between Absent and Late keeps
// what was typed; on Present or unmarked it counts for nothing.

import type { AttendanceEntry, AttendanceStatus, SavedAttendanceEntry } from '@/services/types/attendance'

/** What is on screen: a student's mark, or null/absent when unmarked. */
export type AttendanceMarks = Record<string, AttendanceStatus | null | undefined>
/** What the server holds for the day. */
export type SavedAttendance = Record<string, AttendanceStatus>

export interface MarkDetail {
  reasonId: string | null
  note: string | null
}
export type MarkDetails = Record<string, MarkDetail | undefined>
export const NO_DETAIL: MarkDetail = { reasonId: null, note: null }

/** Whether a mark can have a reason and a note. */
export const takesDetail = (status: AttendanceStatus | null | undefined): boolean => status === 'ABSENT' || status === 'LATE'

const hasDetail = (d: MarkDetail): boolean => d.reasonId !== null || d.note !== null
const sameDetail = (a: MarkDetail, b: MarkDetail): boolean => a.reasonId === b.reasonId && a.note === b.note

/** The detail that counts for a student: none unless they are Absent or Late; an empty note is none. */
export function detailOf(studentId: string, marks: AttendanceMarks, details: MarkDetails): MarkDetail {
  const detail = details[studentId]
  if (!detail || !takesDetail(marks[studentId])) return NO_DETAIL
  return { reasonId: detail.reasonId, note: detail.note?.trim() || null }
}

/** Every student's detail that counts: what is stored once `marks` and `details` are saved. */
export function detailsFrom(marks: AttendanceMarks, details: MarkDetails): MarkDetails {
  const kept: MarkDetails = {}
  for (const id of Object.keys(details)) {
    const detail = detailOf(id, marks, details)
    if (hasDetail(detail)) kept[id] = detail
  }
  return kept
}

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

/** What a family's report says the mark of a day is (lib/absenceReports reportedMarks). */
export interface ReportedMark {
  status: 'ABSENT' | 'LATE'
  reasonId: string | null
}
export type ReportedMarks = Record<string, ReportedMark | undefined>

/** "Present" given to many students at once, kept so it can be taken back. */
export interface BulkMark {
  /** Who changed, and to what: Present, or what their family reported. */
  given: SavedAttendance
  /** What each of them had. */
  before: AttendanceMarks
}

/** The listed students with no mark yet. */
export const unmarkedOf = (marks: AttendanceMarks, studentIds: readonly string[]): string[] => studentIds.filter((id) => !marks[id])

/**
 * Everyone in `ids` present, except a child whose family reported them away or
 * late: that one keeps the mark they have, or gets the reported one.
 */
export function bulkPresent(marks: AttendanceMarks, ids: readonly string[], reported: ReportedMarks = {}): BulkMark {
  const given: SavedAttendance = {}
  for (const id of ids) {
    const said = reported[id]
    const next = said ? (marks[id] ?? said.status) : 'PRESENT'
    if (marks[id] !== next) given[id] = next
  }
  return { given, before: Object.fromEntries(Object.keys(given).map((id) => [id, marks[id] ?? null])) }
}

export const applyBulk = (marks: AttendanceMarks, bulk: BulkMark): AttendanceMarks => ({ ...marks, ...bulk.given })

/** "12 marked present", "11 marked present, 2 as reported by their families". */
export function bulkWords({ given }: BulkMark): string {
  const all = Object.values(given)
  const present = all.filter((s) => s === 'PRESENT').length
  const reported = all.length - present
  if (reported === 0) return `${present} marked present`
  const family = reported === 1 ? 'their family' : 'their families'
  return present === 0 ? `${reported} marked as reported by ${family}` : `${present} marked present, ${reported} as reported by ${family}`
}

/** The family's reason filled in for each of `ids` that now has the reported mark and no reason of its own. */
export function withReportedReasons(details: MarkDetails, marks: AttendanceMarks, ids: readonly string[], reported: ReportedMarks): MarkDetails {
  const next = { ...details }
  for (const id of ids) {
    const said = reported[id]
    if (said?.reasonId && marks[id] === said.status && !next[id]?.reasonId) next[id] = { reasonId: said.reasonId, note: next[id]?.note ?? null }
  }
  return next
}

/** Takes a bulk mark back. A student given another mark since keeps that one. */
export function undoBulk(marks: AttendanceMarks, bulk: BulkMark): AttendanceMarks {
  const next = { ...marks }
  for (const [id, status] of Object.entries(bulk.given)) if (marks[id] === status) next[id] = bulk.before[id] ?? null
  return next
}

/** What a save has to send to turn `saved` (with `savedDetails`) into `marks` (with `details`). */
export function attendanceChanges(
  marks: AttendanceMarks,
  saved: SavedAttendance,
  details: MarkDetails = {},
  savedDetails: MarkDetails = {},
): AttendanceChanges {
  const entries: AttendanceEntry[] = []
  const cleared: string[] = []
  for (const [studentId, status] of Object.entries(marks)) {
    if (status) {
      const detail = detailOf(studentId, marks, details)
      const before = detailOf(studentId, saved, savedDetails)
      if (saved[studentId] === status && sameDetail(detail, before)) continue
      const named = takesDetail(status) && (hasDetail(detail) || hasDetail(before))
      entries.push({ studentId, status, ...(named && detail) })
    } else if (saved[studentId]) {
      cleared.push(studentId)
    }
  }
  return { entries, cleared }
}

/** How many students a save would touch. Zero means there is nothing to save. */
export function countChanges(
  marks: AttendanceMarks,
  saved: SavedAttendance,
  details: MarkDetails = {},
  savedDetails: MarkDetails = {},
): number {
  const { entries, cleared } = attendanceChanges(marks, saved, details, savedDetails)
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
  /** The reason and note of each saved mark that has one. */
  details: MarkDetails
}

/** A day's saved marks as the server lists them. */
export function savedDayFromEntries(entries: readonly SavedAttendanceEntry[]): SavedDay {
  const fromGeneral = new Set<string>()
  const details: MarkDetails = {}
  for (const { studentId, source, reasonId = null, note = null } of entries) {
    if (source === 'general') fromGeneral.add(studentId)
    if (reasonId || note) details[studentId] = { reasonId, note }
  }
  return { saved: savedFromEntries(entries), fromGeneral, details }
}

/** Whether a student shows the mark General Attendance gave them: until it is changed on screen. */
export function showsGeneralMark(studentId: string, marks: AttendanceMarks, day: SavedDay, details: MarkDetails = day.details): boolean {
  return (
    day.fromGeneral.has(studentId) &&
    (marks[studentId] ?? null) === (day.saved[studentId] ?? null) &&
    sameDetail(detailOf(studentId, marks, details), detailOf(studentId, day.saved, day.details))
  )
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

/** The same for the reasons and notes: what is saved now, with those of every student changed on screen kept. */
export function detailsSavedElsewhere(
  screen: { marks: AttendanceMarks; details: MarkDetails; saved: SavedAttendance; savedDetails: MarkDetails },
  fresh: MarkDetails,
): MarkDetails {
  const next: MarkDetails = { ...fresh }
  const { entries } = attendanceChanges(screen.marks, screen.saved, screen.details, screen.savedDetails)
  for (const { studentId } of entries) next[studentId] = screen.details[studentId]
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

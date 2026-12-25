// src/lib/attendanceReasons.ts
// Words and small rules for absence reasons, shared by the roll, the Absences
// page, the student profile, the parent portal and the app. An absence or late
// with no reason is neither excused nor unexcused. Pure
// (attendanceReasons.test.ts).

import type { AttendanceReason } from '@/services/types/attendance'

export const NO_REASON = 'No reason given'
export const MAX_NOTE = 500
/** Beside every note box: who can read it. */
export const NOTE_HINT = 'Only staff can see this note. Families see the reason.'

export const excusedLabel = (excused: boolean): string => (excused ? 'Excused' : 'Unexcused')

/** "Sick · Excused", or "No reason given". */
export const reasonLine = (reason: string | null | undefined, excused: boolean | null | undefined): string =>
  reason ? (excused == null ? reason : `${reason} · ${excusedLabel(excused)}`) : NO_REASON

/** The reasons a roll offers: the ones in use, plus the one this mark already has when it was retired since. */
export const offeredReasons = (reasons: readonly AttendanceReason[], currentId: string | null): AttendanceReason[] =>
  reasons.filter((r) => !r.retired || r.reasonId === currentId)

/** The list with one reason moved a place up (-1) or down (1) among those shown with it (in use, or retired). */
export function moveReason(reasons: readonly AttendanceReason[], reasonId: string, by: -1 | 1): AttendanceReason[] {
  const next = [...reasons]
  const from = next.findIndex((r) => r.reasonId === reasonId)
  if (from < 0) return next
  let to = from + by
  while (next[to] && next[to].retired !== next[from].retired) to += by
  if (!next[to]) return next
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

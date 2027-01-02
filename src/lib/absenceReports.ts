// src/lib/absenceReports.ts
// What a family tells the school: a child is away, will be late, or leaves
// early. The words for it, and what a roll makes of it. Shared by the parent
// portal, the rolls, the Absences page and the app. The server decides what is
// allowed (schoolmule-backend services/absences/rules.js); `draftProblem` only
// says the plain ones sooner. Pure (absenceReports.test.ts).

import type { AbsenceReport, FamilyReport, ReportDraft, ReportKind } from '@/services/types/attendance'
import type { ReportedMarks } from './attendanceRoll'

export const MAX_REPORT_NOTE = 500

export const REPORT_KINDS: readonly { id: ReportKind; label: string }[] = [
  { id: 'absent', label: 'Absent' },
  { id: 'late', label: 'Coming late' },
  { id: 'early', label: 'Leaving early' },
]

/** "13:05" → "1:05 p.m." */
export function timeWords(time: string): string {
  const [h, m] = time.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`
}

const noon = (day: string) => new Date(`${day}T12:00:00Z`)
const inWords = (day: string, options: Intl.DateTimeFormatOptions) => noon(day).toLocaleDateString('en-CA', { ...options, timeZone: 'UTC' })

/** "Friday, January 8", or "January 8 to 12", "January 29 to February 2". */
export function daysWords(from: string, to: string): string {
  if (from === to) return inWords(from, { weekday: 'long', month: 'long', day: 'numeric' })
  const sameMonth = from.slice(0, 7) === to.slice(0, 7)
  return `${inWords(from, { month: 'long', day: 'numeric' })} to ${inWords(to, sameMonth ? { day: 'numeric' } : { month: 'long', day: 'numeric' })}`
}

/** "Absent", "Coming in at 10:30 a.m.", "Coming late", "Leaving at 2:00 p.m." */
export function kindWords({ kind, time }: Pick<ReportDraft, 'kind' | 'time'>): string {
  if (kind === 'absent') return 'Absent'
  if (kind === 'late') return time ? `Coming in at ${timeWords(time)}` : 'Coming late'
  return time ? `Leaving at ${timeWords(time)}` : 'Leaving early'
}

/** One line for a roll: "Family reported: Absent, Sick". */
export const reportLine = (r: Pick<AbsenceReport, 'kind' | 'time' | 'reason' | 'byStaff'>): string =>
  `${r.byStaff ? 'Told to the office' : 'Family reported'}: ${kindWords(r)}${r.reason ? `, ${r.reason}` : ''}`

/** Everything reported about each student, oldest first. */
export function reportsByStudent(reports: readonly AbsenceReport[]): Record<string, AbsenceReport[]> {
  const byStudent: Record<string, AbsenceReport[]> = {}
  for (const r of [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) (byStudent[r.studentId] ??= []).push(r)
  return byStudent
}

/**
 * The mark each family's report stands for, on a day these reports cover. Of
 * two (both guardians wrote, or the office did too) the newest counts.
 * Leaving early is no mark.
 */
export function reportedMarks(reports: readonly AbsenceReport[]): ReportedMarks {
  const marks: ReportedMarks = {}
  for (const [studentId, theirs] of Object.entries(reportsByStudent(reports))) {
    const said = theirs.filter((r) => r.kind !== 'early').pop()
    if (said) marks[studentId] = { status: said.kind === 'absent' ? 'ABSENT' : 'LATE', reasonId: said.reasonId }
  }
  return marks
}

/** How long after an absence a parent can still say why in the portal. */
export const EXPLAIN_DAYS = 14

/** What was told about one child's day, if anything. Leaving early explains no absence. */
export const toldAbout = (reports: readonly FamilyReport[], studentId: string, day: string): FamilyReport | undefined =>
  reports.find((r) => r.studentId === studentId && r.kind !== 'early' && r.from <= day && r.to >= day)

export const emptyReport = (day: string): ReportDraft => ({ kind: 'absent', from: day, to: day, time: null, reasonId: null, note: null })

export const draftOf = ({ kind, from, to, time, reasonId, note }: ReportDraft): ReportDraft => ({ kind, from, to, time, reasonId, note })

/** What is sent: only what belongs to this kind. Late and early are about one day. */
export const readyReport = (d: ReportDraft): ReportDraft => ({
  ...d,
  to: d.kind === 'absent' && d.to > d.from ? d.to : d.from,
  time: d.kind === 'absent' ? null : d.time || null,
  note: d.note?.trim() || null,
})

/** What is still missing, or null. */
export function draftProblem(d: ReportDraft, { needsReason = false }: { needsReason?: boolean } = {}): string | null {
  if (!d.from) return 'Pick the day.'
  if (d.kind === 'absent' && d.to && d.to < d.from) return 'The last day can’t be before the first.'
  if (d.kind === 'early' && !d.time) return 'Say when they will be picked up.'
  if (needsReason && d.kind === 'absent' && !d.reasonId) return 'Pick a reason.'
  return null
}

// src/lib/reportRoster.ts
// The progress reports and report cards pages list every student once for
// the chosen term: their report, if one was generated, and whether it went to
// the family. This file turns the students list and the term's report rows
// into that roster, and owns its filters and counts, so both pages and the
// app read the same statuses. Report cards also show whose teacher comments
// are in (`CommentsStatus`). Platform-neutral: the app copies it verbatim.

import { getGradeNumericValue } from '@/lib/schoolUtils'

/** A report row as GET /progress-reports/reports/term/:term/school/:school and GET /report-cards/view return it (snake_case; camelCase tolerated). */
export interface RawReport {
  student_id?: string
  studentId?: string
  term?: string
  student_name?: string
  studentName?: string
  grade?: string | number | null
  file_path?: string
  filePath?: string
  generated_at?: string | null
  generatedAt?: string | null
  email_sent?: boolean | null
  emailSent?: boolean | null
  email_sent_at?: string | null
  emailSentAt?: string | null
}

/** One generated report PDF. `filePath` is the key every download, view and delete call takes. */
export interface ReportFile {
  studentId: string
  studentName: string
  grade: string
  term: string
  filePath: string
  generatedAt: string | null
  emailSent: boolean
  emailSentAt: string | null
}

/**
 * Where a student's report stands this term.
 * - none: no report yet
 * - ready: generated, not emailed
 * - emailed: emailed to the family
 * - updated: regenerated after it was emailed, so the family has the older PDF
 */
export type RosterStatus = 'none' | 'ready' | 'emailed' | 'updated'

export interface RosterRow<S> {
  studentId: string
  name: string
  /** The grade as a string ('JK', '3'), '-' when unknown. */
  grade: string
  /** Null for a report whose student is no longer on the list; it can still be viewed or deleted. */
  student: S | null
  report: ReportFile | null
  status: RosterStatus
}

/** The `status` URL filter. '' shows everyone; 'emailed' includes 'updated' (they were emailed too). */
export type StatusFilter = '' | 'none' | 'ready' | 'emailed' | 'updated'

export const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: '', label: 'All students' },
  { value: 'none', label: 'Not generated' },
  { value: 'ready', label: 'Ready to email' },
  { value: 'emailed', label: 'Emailed' },
  { value: 'updated', label: 'Updated since emailed' },
]

export const isStatusFilter = (value: string): value is StatusFilter => STATUS_FILTERS.some((f) => f.value === value)

const gradeKey = (grade: unknown): string => (grade === null || grade === undefined || grade === '' ? '-' : String(grade))

export const normalizeReport = (r: RawReport): ReportFile => ({
  studentId: r.student_id || r.studentId || '',
  studentName: r.student_name || r.studentName || '',
  grade: gradeKey(r.grade),
  term: r.term || '',
  filePath: r.file_path || r.filePath || '',
  generatedAt: r.generated_at || r.generatedAt || null,
  emailSent: Boolean(r.email_sent ?? r.emailSent),
  emailSentAt: r.email_sent_at || r.emailSentAt || null,
})

export function reportStatus(report: ReportFile | null): RosterStatus {
  if (!report) return 'none'
  if (!report.emailSent) return 'ready'
  const generated = report.generatedAt ? Date.parse(report.generatedAt) : NaN
  const sent = report.emailSentAt ? Date.parse(report.emailSentAt) : NaN
  return Number.isFinite(generated) && Number.isFinite(sent) && generated > sent ? 'updated' : 'emailed'
}

const byGradeThenName = <T extends { grade: string; name: string }>(a: T, b: T) => {
  if (a.grade === '-' || b.grade === '-') return a.grade === b.grade ? a.name.localeCompare(b.name) : a.grade === '-' ? 1 : -1
  return getGradeNumericValue(a.grade) - getGradeNumericValue(b.grade) || a.name.localeCompare(b.name)
}

/** Every student once, with their report for the term; grades in school order, names A–Z inside. */
export function buildRoster<S extends { studentId: string; name: string; grade?: unknown }>(
  students: S[],
  reports: ReportFile[],
): RosterRow<S>[] {
  const reportFor = new Map(reports.map((r) => [r.studentId, r]))
  const rows: RosterRow<S>[] = students.map((s) => {
    const report = reportFor.get(s.studentId) ?? null
    return { studentId: s.studentId, name: s.name, grade: gradeKey(s.grade), student: s, report, status: reportStatus(report) }
  })
  const listed = new Set(students.map((s) => s.studentId))
  for (const r of reports) {
    if (!listed.has(r.studentId)) {
      rows.push({ studentId: r.studentId, name: r.studentName, grade: r.grade, student: null, report: r, status: reportStatus(r) })
    }
  }
  return rows.sort(byGradeThenName)
}

export function matchesStatus(row: { status: RosterStatus }, filter: StatusFilter): boolean {
  if (!filter) return true
  if (filter === 'emailed') return row.status === 'emailed' || row.status === 'updated'
  return row.status === filter
}

/** The `grades` URL filter: a comma list of the grades shown; empty shows every grade. */
export const parseGradeList = (raw: string): string[] => (raw ? raw.split(',').filter(Boolean) : [])

export const inGrades = (row: { grade: string }, grades: string[]): boolean => grades.length === 0 || grades.includes(row.grade)

export function filterRoster<R extends { grade: string; name: string; status: RosterStatus }>(
  rows: R[],
  { grades, status, q }: { grades: string[]; status: StatusFilter; q: string },
): R[] {
  const needle = q.trim().toLowerCase()
  return rows.filter((r) => inGrades(r, grades) && matchesStatus(r, status) && (!needle || r.name.toLowerCase().includes(needle)))
}

export interface RosterCounts {
  total: number
  /** Has a report (ready + emailed + updated). */
  generated: number
  /** Was emailed (emailed + updated). */
  emailed: number
  ready: number
  none: number
  updated: number
}

export function rosterCounts(rows: { status: RosterStatus }[]): RosterCounts {
  const c = { total: rows.length, generated: 0, emailed: 0, ready: 0, none: 0, updated: 0 }
  for (const r of rows) {
    if (r.status === 'none') c.none += 1
    else {
      c.generated += 1
      if (r.status === 'ready') c.ready += 1
      else c.emailed += 1
      if (r.status === 'updated') c.updated += 1
    }
  }
  return c
}

/** Counts per grade, grades in school order ('-' last). */
export function gradeBreakdown(rows: { grade: string; status: RosterStatus }[]): { grade: string; counts: RosterCounts }[] {
  const groups = new Map<string, { status: RosterStatus }[]>()
  for (const r of rows) {
    if (!groups.has(r.grade)) groups.set(r.grade, [])
    groups.get(r.grade)!.push(r)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === '-' ? 1 : b === '-' ? -1 : getGradeNumericValue(a) - getGradeNumericValue(b)))
    .map(([grade, list]) => ({ grade, counts: rosterCounts(list) }))
}

/** "Grade 3", "JK", "SK"; '-' reads as "No grade". */
export const gradeLabel = (grade: string): string => (grade === '-' ? 'No grade' : grade === 'JK' || grade === 'SK' ? grade : `Grade ${grade}`)

/**
 * What a selection can act on: generate needs a student on the list; download
 * and delete need a report; email needs one not yet sent. A student waiting
 * to be generated (`waiting`, src/lib/reportGeneration.ts) is left out of
 * generate, email and delete: an email would attach the old PDF, and a
 * delete would be undone when the new one prints. Their current PDF can
 * still be downloaded (`downloadPaths`).
 */
export function selectionTargets<S>(rows: RosterRow<S>[], selectedIds: string[], waiting?: Map<string, unknown>) {
  const picked = rows.filter((r) => selectedIds.includes(r.studentId))
  const settled = picked.filter((r) => !waiting?.has(r.studentId))
  return {
    rows: picked,
    generateIds: settled.filter((r) => r.student).map((r) => r.studentId),
    filePaths: settled.map((r) => r.report?.filePath || '').filter(Boolean),
    downloadPaths: picked.map((r) => r.report?.filePath || '').filter(Boolean),
    emailIds: settled.filter((r) => r.status === 'ready').map((r) => r.studentId),
    replacing: settled.filter((r) => r.student && r.report).length,
  }
}

/** Oct 12 (a timestamp, read in local time). Empty when missing or unreadable. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** The Report column: "Not generated", "Generated Oct 12" or "Updated Oct 20". */
export function reportLine(row: { status: RosterStatus; report: ReportFile | null }): string {
  if (!row.report) return 'Not generated'
  const date = shortDate(row.report.generatedAt)
  const verb = row.status === 'updated' ? 'Updated' : 'Generated'
  return date ? `${verb} ${date}` : verb
}

/** The family-email line for a report that was sent: "Emailed Oct 14", plus ", before the update" when regenerated since. */
export function emailedLine(row: { status: RosterStatus; report: ReportFile | null }): string {
  const date = shortDate(row.report?.emailSentAt)
  const base = date ? `Emailed ${date}` : 'Emailed'
  return row.status === 'updated' ? `${base}, before the update` : base
}

/** What a finished Generate made, and who was skipped and why. */
export interface GenerateOutcome {
  generated: string[]
  failed: { studentId: string; error: string }[]
}

/** The server's skip reasons, said the way the results list shows them. */
export function generateErrorText(error: string, term: string): string {
  if (/not enrolled in any classes/i.test(error)) return `Not in any ${term} class yet. Add them to a class, then generate again.`
  if (/student not found/i.test(error)) return 'This student is no longer on the list.'
  if (/term .* not found/i.test(error)) return `${term} isn't set up for this school.`
  return error
}

/** A date as YYYY-MM-DD in the device's own time zone (the default report date). */
export function localDateISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * GET /report-cards/comments-status: for a grade 1-8 student with a class in
 * the term, how many of those classes have work habits, behaviour and a
 * comment entered, and which classes don't (with their teacher). JK and SK
 * students aren't listed (their cards have no class comments).
 */
export interface CommentsStatus {
  studentId: string
  total: number
  complete: number
  missing: { classId: string; subject: string; teacherName: string | null }[]
}

export const commentsMissing = (status: CommentsStatus | null | undefined): boolean => !!status && status.complete < status.total

/** The comments column: "All 8 in", "6 of 8 classes"; '' when there is nothing to count. */
export function commentsLine(status: CommentsStatus | null | undefined): string {
  if (!status || status.total === 0) return ''
  if (status.complete === status.total) return status.total === 1 ? 'In' : `All ${status.total} in`
  return `${status.complete} of ${status.total} class${status.total === 1 ? '' : 'es'}`
}

/** "Math, Science and Art": the classes still missing comments. */
export function missingSubjects(status: CommentsStatus | null | undefined): string {
  const subjects = (status?.missing ?? []).map((m) => m.subject || 'A class')
  if (subjects.length <= 1) return subjects.join('')
  return `${subjects.slice(0, -1).join(', ')} and ${subjects[subjects.length - 1]}`
}

/**
 * What a report waits for before it is complete, in words: teachers' comments
 * in JK to Grade 8, locked marks in Grades 9 to 12 (the same `CommentsStatus`
 * shape, GET /high-school/reporting-periods/:id/report-cards).
 */
export interface ReadinessWords {
  /** The column's heading. */
  column: string
  /** The filter chip. */
  chip: string
  /** Before the count on a phone: "Comments: 6 of 8 classes". */
  prefix: string
  noneYet: string
  /** Before the classes still waited for. */
  missing: string
  /** On hover, for a student with nothing to count. */
  nothing: (grade: string) => string
  /** "12 of 14 students have …" */
  summary: string
  /** In the Generate missing list: nothing in, or the classes still missing. */
  gap: (status: CommentsStatus) => string
  /** Over that list while `n` ticked students have a gap. */
  gapsNote: (n: number) => string
  /** A report can't be made until it is complete, so these students start unticked. */
  required: boolean
}

export const COMMENTS_IN: ReadinessWords = {
  column: 'Teacher comments',
  chip: 'Comments missing',
  prefix: 'Comments: ',
  noneYet: 'None in yet',
  missing: 'Missing',
  nothing: (grade) => (grade === 'JK' || grade === 'SK' ? 'JK and SK report cards have no class comments' : 'Not in a class this term'),
  summary: "students have every class's comments in.",
  gap: (s) => (s.complete === 0 ? 'No teacher comments in yet' : `Comments missing in ${missingSubjects(s)}`),
  gapsNote: (n) => `${n} ticked student${n === 1 ? ' is' : 's are'} missing teacher comments in a class. Those comments print blank on ${n === 1 ? 'their report card' : 'their report cards'}.`,
  required: false,
}

export const MARKS_LOCKED: ReadinessWords = {
  column: 'Marks locked',
  chip: 'Marks not locked',
  prefix: 'Marks: ',
  noneYet: 'None locked yet',
  missing: 'Not locked:',
  nothing: () => 'No course is reported in this period',
  summary: "students have every course's marks locked.",
  gap: (s) => (s.complete === 0 ? 'No marks locked yet' : `Marks not locked in ${missingSubjects(s)}`),
  gapsNote: (n) => `${n} ticked student${n === 1 ? " has marks that aren't" : "s have marks that aren't"} locked yet. Their report card${n === 1 ? '' : 's'} can't be made until the office locks them in Course marks.`,
  required: true,
}

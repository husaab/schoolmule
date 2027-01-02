// src/lib/courseMarks.ts
// Reporting periods and final marks for Grades 9 to 12: the words, and what a
// mark sheet's form sends (the app copies this file). The server decides what
// may change and what is missing (backend: services/secondary/markSheets.js).

import type {
  ClassCourse, LearningSkill, MarkEntryInput, MarkSheetStatus, MarkSheetStudent, PeriodClass, PeriodRole, ReportingPeriod, ReportingPeriodInput, SkillLevel,
} from '@/services/types/highSchool'

export const LEARNING_SKILLS: readonly { id: LearningSkill; label: string }[] = [
  { id: 'responsibility', label: 'Responsibility' },
  { id: 'organization', label: 'Organization' },
  { id: 'independentWork', label: 'Independent work' },
  { id: 'collaboration', label: 'Collaboration' },
  { id: 'initiative', label: 'Initiative' },
  { id: 'selfRegulation', label: 'Self-regulation' },
]
export const SKILL_LEVELS: readonly { id: SkillLevel; label: string }[] = [
  { id: 'E', label: 'Excellent' },
  { id: 'G', label: 'Good' },
  { id: 'S', label: 'Satisfactory' },
  { id: 'N', label: 'Needs improvement' },
]
/** Said once over a sheet, as its boxes show the letters only. */
export const SKILL_KEY = SKILL_LEVELS.map((l) => `${l.id} ${l.label.toLowerCase()}`).join(', ')
/** The server's limit. */
export const COMMENT_MAX = 1500

// ── Periods ──

export const ROLES: readonly { id: PeriodRole; label: string }[] = [
  { id: 'none', label: 'Not reported' },
  { id: 'interim', label: 'Interim report' },
  { id: 'final', label: 'Final mark' },
]
export const roleLabel = (role: PeriodRole): string => ROLES.find((r) => r.id === role)?.label ?? ''

/** "Jan 31, 2027" from a calendar day. */
export const dayWords = (iso: string): string =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })

/** "Semester courses: final mark. Full-year courses: interim report." */
export const periodRoles = (p: Pick<ReportingPeriod, 'semesterRole' | 'fullYearRole'>): string =>
  [['Semester courses', p.semesterRole], ['Full-year courses', p.fullYearRole]]
    .filter(([, role]) => role !== 'none')
    .map(([what, role]) => `${what}: ${roleLabel(role as PeriodRole).toLowerCase()}.`)
    .join(' ')

/** What a period is for a class (the server's roleFor). */
export const roleForClass = (p: ReportingPeriod, cls: { termId: string; course?: ClassCourse | null }): PeriodRole =>
  !cls.course ? 'none' : cls.course.span === 'full_year' ? p.fullYearRole : p.termId === cls.termId ? p.semesterRole : 'none'

/** The period people are working on: the first whose report cards haven't gone home, else the last. */
export const currentPeriod = <P extends Pick<ReportingPeriod, 'issuedOn'>>(periods: readonly P[], today: string): P | null =>
  periods.find((p) => p.issuedOn >= today) ?? periods[periods.length - 1] ?? null

export const periodProblem = (p: ReportingPeriodInput): string | null => {
  if (!p.name.trim()) return 'Give the reporting period a name.'
  if (!p.termId) return 'Choose the term it belongs to.'
  if (!p.startsOn || !p.endsOn || !p.issuedOn) return 'Fill in its three dates.'
  if (p.endsOn < p.startsOn) return 'The last day is before the first.'
  return p.semesterRole === 'none' && p.fullYearRole === 'none' ? 'It has to report on semester courses, full-year courses or both.' : null
}

// ── Where a class's marks are ──

export const statusWords = (status: MarkSheetStatus): string => ({ open: 'With the teacher', submitted: 'Ready to lock', locked: 'Locked' })[status]
export const STATUS_TONE: Record<MarkSheetStatus, string> = {
  open: 'bg-slate-100 text-slate-700',
  submitted: 'bg-amber-50 text-amber-800',
  locked: 'bg-emerald-50 text-emerald-800',
}
export const countByStatus = (classes: readonly PeriodClass[]): Record<MarkSheetStatus, number> => ({
  open: classes.filter((c) => c.status === 'open').length,
  submitted: classes.filter((c) => c.status === 'submitted').length,
  locked: classes.filter((c) => c.status === 'locked').length,
})

// ── One student's entry, as typed ──

export interface MarkEntry {
  /** '' follows the gradebook; 'I' is not enough evidence for a mark. */
  mark: string
  skills: Record<LearningSkill, SkillLevel | null>
  comment: string
  esl: boolean
  iep: boolean
}

export const entryOf = (s: MarkSheetStudent): MarkEntry => ({
  mark: s.markCode ?? (s.typed && s.mark !== null ? String(s.mark) : ''), skills: s.skills, comment: s.comment, esl: s.esl, iep: s.iep,
})
export const sameEntry = (a: MarkEntry, b: MarkEntry): boolean =>
  a.mark.trim() === b.mark.trim() && a.comment.trim() === b.comment.trim() && a.esl === b.esl && a.iep === b.iep && LEARNING_SKILLS.every((k) => a.skills[k.id] === b.skills[k.id])

export const markProblem = (typed: string): string | null => {
  const t = typed.trim().toUpperCase()
  return t === '' || t === 'I' || (/^\d{1,3}$/.test(t) && Number(t) <= 100) ? null : 'A whole number from 0 to 100, or I.'
}

const markPart = (typed: string): Pick<MarkEntryInput, 'mark' | 'markCode'> => {
  const t = typed.trim().toUpperCase()
  return t === 'I' ? { markCode: 'I' } : { mark: t === '' ? null : Number(t) }
}
export const entryInput = (attemptId: string, e: MarkEntry): MarkEntryInput => ({ attemptId, ...markPart(e.mark), skills: e.skills, comment: e.comment.trim(), esl: e.esl, iep: e.iep })

/** What a correction changes from the locked entry; null when nothing does. */
export const correctionInput = (before: MarkEntry, after: MarkEntry): Omit<MarkEntryInput, 'attemptId'> | null => {
  const skills = Object.fromEntries(LEARNING_SKILLS.filter((k) => before.skills[k.id] !== after.skills[k.id]).map((k) => [k.id, after.skills[k.id]]))
  const change = {
    ...(before.mark.trim() !== after.mark.trim() && markPart(after.mark)),
    ...(Object.keys(skills).length > 0 && { skills }),
    ...(before.comment.trim() !== after.comment.trim() && { comment: after.comment.trim() }),
    ...(before.esl !== after.esl && { esl: after.esl }),
    ...(before.iep !== after.iep && { iep: after.iep }),
  }
  return Object.keys(change).length ? change : null
}

/** "Missed 3 of 40, late twice" */
export const attendanceWords = ({ missed, total, late }: MarkSheetStudent['attendance']): string =>
  total === 0 ? 'No attendance taken' : `Missed ${missed} of ${total}${late ? `, late ${late === 1 ? 'once' : late === 2 ? 'twice' : `${late} times`}` : ''}`

/** What is missing, by student: "has no mark yet" and the like. */
export const problemsFor = (problems: readonly { attemptId: string; message: string }[], attemptId: string): string[] =>
  problems.filter((p) => p.attemptId === attemptId).map((p) => p.message)

// src/lib/highSchoolRecord.ts
// A student's credits and diploma progress, in words (the app copies this
// file). Nothing is worked out again here: the numbers are the server's
// (backend: services/secondary/diploma.js).

import type { CourseAttempt, CourseAttendance, DiplomaProgress, FamilyAttempt, PriorCreditInput } from '@/services/types/highSchool'
import { creditWords } from './courses'

const credits = (n: number): string => (n === 1 ? '1 credit' : n === 0.5 ? 'half a credit' : `${n} credits`)

/** "18 of 30 credits. 9 compulsory credits to go." */
export const progressLine = (p: DiplomaProgress): string => {
  const earned = `${p.credits.earned} of ${p.credits.needed} credits.`
  if (p.compulsory.left === null) return earned
  return `${earned} ${p.compulsory.left === 0 ? 'Every compulsory credit is earned.' : `${credits(p.compulsory.left).replace('credit', 'compulsory credit')} to go.`}`
}

/** What is left for the diploma, shortest first; empty when it can be granted. */
export const leftToDo = (p: DiplomaProgress): string[] => [
  ...(p.credits.left > 0 ? [credits(p.credits.left)] : []),
  ...p.other.filter((r) => !r.met).map((r) => (r.id === 'hours' ? `${Math.max(0, Math.round(((r.needed ?? 0) - (r.done ?? 0)) * 100) / 100)} community hours` : r.label.toLowerCase())),
]

export type AttemptTone = 'good' | 'bad' | 'wait' | 'quiet'
/** Where a course stands: "Taking it now", "Failed", "Left, to decide". */
export const attemptStatus = (a: Pick<CourseAttempt, 'attemptId' | 'source' | 'status' | 'creditEarned'> & { markToCome?: boolean }, repeated: readonly string[] = []): { label: string; tone: AttemptTone } => {
  if (a.source === 'equivalent') return { label: 'Granted', tone: 'good' }
  if (a.status === 'completed') return repeated.includes(a.attemptId) ? { label: 'Repeated: counted once', tone: 'quiet' } : { label: a.creditEarned > 0 ? 'Passed' : 'Completed', tone: 'good' }
  if (a.status === 'failed') return { label: 'No credit', tone: 'bad' }
  if (a.markToCome) return { label: 'Mark to come', tone: 'quiet' }
  if (a.status === 'enrolled') return { label: 'Taking it now', tone: 'quiet' }
  if (a.status === 'left') return { label: 'Left: to decide', tone: 'wait' }
  return { label: a.status === 'withdrawn' ? 'Withdrawn' : 'Not recorded', tone: 'quiet' }
}

/** When it was finished, started or left, for the list's order and its year heading. */
export const attemptDay = (a: Pick<CourseAttempt, 'completedOn' | 'endedOn' | 'startedOn'>): string | null => a.completedOn ?? a.endedOn ?? a.startedOn

/** The school year a day is in: "2026–2027". */
export const schoolYearOf = (iso: string | null): string => {
  if (!iso) return 'No date'
  const [y, m] = iso.split('-').map(Number)
  const from = m >= 9 ? y : y - 1
  return `${from}–${from + 1}`
}

/** The record by school year, newest first. A course left with nothing to record isn't listed. */
export const byYear = <A extends Pick<CourseAttempt, 'status' | 'completedOn' | 'endedOn' | 'startedOn'>>(attempts: readonly A[]): { year: string; attempts: A[] }[] => {
  const years = new Map<string, A[]>()
  for (const a of attempts) {
    if (a.status === 'void') continue
    const year = schoolYearOf(attemptDay(a))
    years.set(year, [...(years.get(year) ?? []), a])
  }
  return [...years].sort(([a], [b]) => b.localeCompare(a)).map(([year, list]) => ({ year, attempts: list }))
}

/** What a course earned, or would: "1 credit", "No credit". */
export const earnedWords = (a: Pick<CourseAttempt, 'status' | 'creditEarned'>): string => (a.status === 'enrolled' || a.status === 'left' ? '' : creditWords(a.creditEarned))

/** The label of the requirement a course fills, if it fills one. */
export const requirementOf = (r: { progress: DiplomaProgress }, attemptId: string): string | null =>
  r.progress.compulsory.slots.find((s) => s.courses.includes(attemptId))?.label ?? null

/** "Counts as English, Grade 11"; null for a course that fills no requirement. */
export const countsWords = (r: { progress: DiplomaProgress }, a: Pick<CourseAttempt, 'attemptId' | 'substitution'>): string | null => {
  const fills = requirementOf(r, a.attemptId)
  return fills && `${a.substitution ? 'Substituted for' : 'Counts as'} ${fills.replace(/^One more/, 'one more').replace(/ \(.*\)$/, '')}`
}

/** Only a Grade 11 or 12 withdrawal is ever on a transcript. */
export const canWithdraw = (a: CourseAttempt): boolean => a.grade === '11' || a.grade === '12'

// ── What a family reads ──

/** "3 courses finished, 4 now", for a school that doesn't grant credits. */
export const coursesLine = (attempts: readonly FamilyAttempt[]): string => {
  const now = attempts.filter((a) => a.status === 'enrolled').length
  const done = attempts.filter((a) => a.status === 'completed' || a.status === 'failed').length
  const n = (count: number) => `${count} ${count === 1 ? 'course' : 'courses'}`
  if (done === 0) return now === 0 ? 'No courses yet.' : `Taking ${n(now)} now.`
  return now === 0 ? `${n(done)} finished.` : `${n(done)} finished, ${now} now.`
}

/** "Missed 3 of 41 classes, late twice". */
export const missedWords = ({ missed, late, total }: CourseAttendance): string => {
  if (total === 0) return 'No attendance yet'
  const times = late === 1 ? 'once' : late === 2 ? 'twice' : `${late} times`
  if (missed === 0) return late === 0 ? 'None missed' : `None missed, late ${times}`
  return `Missed ${missed} of ${total} ${total === 1 ? 'class' : 'classes'}${late === 0 ? '' : `, late ${times}`}`
}

// ── Credits from before ──

export interface PriorDraft {
  source: 'transfer' | 'equivalent'
  code: string
  title: string
  grade: string
  mark: string
  credits: string
  compulsoryCredits: string
  completedOn: string
  otherSchool: string
  online: boolean
}
const typed = (n: number | null): string => (n === null ? '' : String(n))
export const priorDraft = (a: CourseAttempt | null): PriorDraft => ({
  source: a?.source === 'equivalent' ? 'equivalent' : 'transfer', code: a?.code ?? '', title: a?.title ?? '', grade: a?.grade ?? '', mark: typed(a?.mark ?? null),
  credits: typed(a?.creditValue ?? null), compulsoryCredits: typed(a?.compulsoryCredits ?? null), completedOn: a?.completedOn ?? '', otherSchool: a?.otherSchool ?? '', online: a?.online ?? false,
})

const halves = (value: string, max: number) => /^\d+(\.[05])?$/.test(value.trim()) && Number(value) > 0 && Number(value) <= max
export const wholeMark = (value: string): boolean => /^\d{1,3}$/.test(value.trim()) && Number(value) <= 100

export const priorProblem = (d: PriorDraft): string | null => {
  if (d.source === 'equivalent') {
    if (!halves(d.credits, 30)) return 'Credits are from half a credit to 30, in halves.'
    if (d.compulsoryCredits.trim() && d.compulsoryCredits.trim() !== '0' && (!halves(d.compulsoryCredits, 30) || Number(d.compulsoryCredits) > Number(d.credits))) return 'The compulsory credits are part of the credits granted.'
  } else {
    if (!/^[A-Z]{3}[1-4A-E][A-Z0-9]{0,2}$/i.test(d.code.trim())) return 'Enter the Ministry course code, such as ENG2D.'
    if (!wholeMark(d.mark)) return 'A mark is a whole number from 0 to 100.'
    if (d.credits.trim() && !halves(d.credits, 4)) return 'A course is worth half a credit up to 4, in halves.'
  }
  return d.completedOn ? null : d.source === 'equivalent' ? 'Enter the day they were granted.' : 'Enter when it was completed.'
}

export const priorInput = (d: PriorDraft): PriorCreditInput => ({
  source: d.source, completedOn: d.completedOn, otherSchool: d.otherSchool.trim(), ...(d.title.trim() && { title: d.title.trim() }),
  ...(d.source === 'equivalent'
    ? { credits: Number(d.credits), compulsoryCredits: Number(d.compulsoryCredits || 0) }
    : { code: d.code.trim().toUpperCase(), mark: Number(d.mark), online: d.online, ...(d.grade && { grade: d.grade }), ...(d.credits.trim() && { credits: Number(d.credits) }) }),
})

const CHANGED_WORDS = { mark: 'Mark', credit_earned: 'Credit', transcript_notes: 'Transcript note' }
const valueWords = (v: unknown): string => (v === null || v === undefined || v === '' ? 'none' : String(v))
/** "Mark 48 to 52, credit 0 to 1" from a change; what a course counts toward is only named. */
export const correctionWords = (before: Record<string, unknown>, after: Record<string, unknown>): string => {
  const said = Object.entries(CHANGED_WORDS).filter(([k]) => k in after).map(([k, name]) => `${name} ${valueWords(before[k])} to ${valueWords(after[k])}`)
  if ('counts_as' in after || 'substitution' in after) said.push('What it counts toward')
  return (said.length > 0 ? said : ['Its details']).map((s, i) => (i === 0 ? s : s[0].toLowerCase() + s.slice(1))).join(', ')
}

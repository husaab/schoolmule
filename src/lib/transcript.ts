// src/lib/transcript.ts
// A student's Ontario Student Transcript, in words (the app copies this file).
// What it says and what stops it are the server's (backend:
// services/secondary/transcript.js); here is only how the page puts it.

import type { CourseAttempt, LookalikeRecord, Transcript, TranscriptContents, TranscriptProblem } from '@/services/types/highSchool'

/** Where a problem is put right; null when its own sentence is all there is to do. */
export type ProblemFix = 'records' | 'details' | 'student' | 'settings' | 'leaving'
const FIXES: Record<string, ProblemFix> = {
  SECOND_RECORD: 'records',
  NO_LEGAL_NAME: 'details', NO_ENTRY_DATE: 'details', NO_GRADE9_YEAR: 'details',
  NO_OEN: 'student', NO_BIRTH_DATE: 'student',
  NO_SCHOOL_NUMBER: 'settings', NO_PRINCIPAL: 'settings',
  LEFT_UNDECIDED: 'leaving',
}
export const fixOf = (p: TranscriptProblem): ProblemFix | null => FIXES[p.code] ?? null
export const FIX_LABEL: Record<ProblemFix, string> = {
  records: 'Compare the records', details: 'Open record details', student: 'Edit the student', settings: 'Open School Settings', leaving: 'Say what it was',
}

/** "14 courses, 13.5 credits, 9.5 of them compulsory." */
export const transcriptLine = ({ rows, totals }: TranscriptContents): string => {
  if (rows.length === 0) return 'No courses on it yet.'
  const n = (s: string) => String(Number(s))
  return `${rows.length} ${rows.length === 1 ? 'course' : 'courses'}, ${n(totals.credits)} ${Number(totals.credits) === 1 ? 'credit' : 'credits'}, ${n(totals.compulsory)} of them compulsory.`
}

/** "ENG3U and SCH3U aren't on it: their final marks aren't locked yet." */
export const waitingLine = (codes: readonly string[]): string | null => {
  if (codes.length === 0) return null
  const list = codes.length === 1 ? codes[0] : `${codes.slice(0, -1).join(', ')} and ${codes.at(-1)}`
  return codes.length === 1 ? `${list} isn’t on it: its final marks aren’t locked yet.` : `${list} aren’t on it: their final marks aren’t locked yet.`
}

export const canIssue = (t: Transcript): boolean => t.mayIssue && t.problems.length === 0

const BOXES = [['hours', 'Community involvement'], ['literacy', 'Literacy'], ['online', 'Online learning'], ['financial_literacy', 'Financial literacy']] as const
/** The boxes at the foot of the form: what is ticked beside each. */
export const boxLines = ({ boxes }: TranscriptContents): { label: string; value: string }[] =>
  BOXES.map(([id, label]) => ({ label, value: boxes[id].na ? 'Doesn’t apply' : boxes[id].met ? 'Completed' : 'Not yet' }))

/** What sets the other record apart: "Grade 11 in 2026-2027, born Apr 5, 2010, 6 courses". */
export const lookalikeLine = (o: LookalikeRecord, day: (iso: string) => string): string =>
  [o.grade && `Grade ${o.grade}${o.year ? ` in ${o.year}` : ''}`, o.birthDate && `born ${day(o.birthDate)}`, `${o.courses} ${o.courses === 1 ? 'course' : 'courses'}`].filter(Boolean).join(', ')

/** A course the Note column can say something about. */
export const takesNotes = (a: CourseAttempt): boolean => a.isMinistry && ['completed', 'failed', 'withdrawn'].includes(a.status)

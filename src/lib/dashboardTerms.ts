// src/lib/dashboardTerms.ts
// The terms a home page speaks for: the one that is on, and where the high
// school has terms of its own, its one too (lib/terms.ts). A teacher's classes
// and students come from both.

import { isSecondaryGrade } from '@/lib/grades'
import { splitTerms, termsForGrade } from '@/lib/terms'
import type { ClassesHealthData, SnapshotData } from '@/services/types/analytics'
import type { TermPayload } from '@/services/types/term'

export interface TermNow {
  term: TermPayload
  /** The most recent one before it, among the same grades' terms. */
  previous: TermPayload | null
}

const nowIn = (terms: TermPayload[]): TermNow[] => {
  const term = terms.find((t) => t.isActive) ?? terms[0]
  if (!term) return []
  const before = terms.filter((t) => t.termId !== term.termId && t.startDate < term.startDate).sort((a, b) => (a.startDate < b.startDate ? 1 : -1))
  return [{ term, previous: before[0] ?? null }]
}

/** None, one, or two with the school's own first. With none on, the first listed. */
export const termsNow = (terms: TermPayload[]): TermNow[] => {
  const all = [...nowIn(termsForGrade(terms)), ...(splitTerms(terms) ? nowIn(termsForGrade(terms, '9')) : [])]
  return all.filter((now, i) => all.findIndex((other) => other.term.termId === now.term.termId) === i)
}

/** A teacher's classes in both terms, once each: one just moved over may still be in the other's numbers for a few minutes. */
export const joinHealth = (main: ClassesHealthData, high: ClassesHealthData): ClassesHealthData => {
  const moved = new Set(high.classes.map((c) => c.classId))
  return { ...main, classes: [...main.classes.filter((c) => !moved.has(c.classId)), ...high.classes] }
}

/**
 * Each student once, as the term of their own grade has them. One with no
 * average there but one in the other term (a class that hasn't been moved over)
 * is taken from that one.
 */
export const joinSnapshots = (main: SnapshotData, high: SnapshotData): SnapshotData => {
  const byId = new Map(high.students.map((s) => [s.studentId, s]))
  const joined = main.students.map((inMain) => {
    const inHigh = byId.get(inMain.studentId)
    byId.delete(inMain.studentId)
    if (!inHigh) return inMain
    const [own, other] = isSecondaryGrade(inMain.gradeLevel) ? [inHigh, inMain] : [inMain, inHigh]
    return own.overallAvg === null && other.overallAvg !== null ? other : own
  })
  return { ...main, students: [...joined, ...byId.values()] }
}

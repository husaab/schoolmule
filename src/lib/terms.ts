// src/lib/terms.ts
// Which terms are a grade's. A school may give its high school terms of its
// own (School Settings → Academic Terms): Grades 9 to 12 then go by those, the
// other grades by the rest, and each of the two has one that is on. In a year
// without any, every term is for every grade. The backend's twin is
// utils/terms.js.

import { isSecondaryGrade } from '@/lib/grades'

interface Kind {
  highSchool?: boolean
}
interface TermLike extends Kind {
  name: string
  isActive?: boolean
}

/** True when the high school runs on terms of its own in this list. */
export const splitTerms = (terms: readonly Kind[]): boolean => terms.some((t) => t.highSchool)

/** The terms a grade goes by. No grade: the ones that aren't only for high school. */
export function termsForGrade<T extends Kind>(terms: readonly T[], grade?: string | number | null): T[] {
  if (!splitTerms(terms)) return [...terms]
  const own = terms.filter((t) => Boolean(t.highSchool) === isSecondaryGrade(grade))
  return own.length ? own : [...terms]
}

/** The terms of several grades together (a family's children), in the order given. */
export const termsOfGrades = <T extends Kind>(terms: readonly T[], grades: readonly (string | number | null | undefined)[] = []): T[] =>
  grades.length === 0 ? [...terms] : terms.filter((t) => grades.some((g) => termsForGrade(terms, g).includes(t)))

/** The term that is on for a grade (no grade: for the school). */
export const activeTermFor = <T extends TermLike>(terms: readonly T[], grade?: string | number | null): T | undefined =>
  termsForGrade(terms, grade).find((t) => t.isActive)

/** Every term that is on: one, or two where the high school has its own. None: []. */
export const activeTermNames = (terms: readonly TermLike[]): string[] =>
  [activeTermFor(terms), splitTerms(terms) ? activeTermFor(terms, '9') : undefined]
    .flatMap((t) => (t ? [t.name] : []))
    .filter((name, i, all) => all.indexOf(name) === i)

/** "Term 1", or "Term 1 and Fall"; undefined with none on. */
export const activeTermsLabel = (terms: readonly TermLike[]): string | undefined => activeTermNames(terms).join(' and ') || undefined

/** The one of `options` that starts closest to a term: where its classes most likely go. */
export const closestTerm = <T extends { startDate: string }>(term: { startDate: string } | undefined, options: readonly T[]): T | undefined => {
  if (!term) return options[0]
  const apart = (t: T) => Math.abs(Date.parse(t.startDate) - Date.parse(term.startDate))
  return [...options].sort((a, b) => apart(a) - apart(b))[0]
}

/** A term's name in a list of them all: "Fall (Grades 9 to 12)" where the two kinds stand side by side. */
export const termOptionLabel = (term: TermLike): string => (term.highSchool ? `${term.name} (Grades 9 to 12)` : term.name)

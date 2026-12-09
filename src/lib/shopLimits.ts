// Who can buy a product (slice 6): the grade phrase ("Grades 1 to 3", "JK
// and SK", "Grade 5"), the limit line families see ("For Grades 1 to 3 · 1
// per student"), and whether a child's grade fits. Pure, so the web and the
// app share it (shopLimits.test.ts). The server writes its own `limitLine`
// and checks every order; these mirror it for the editor's preview, and for
// an answer that leaves the line out.

import { gradeRank } from './shopOrders'
import type { PublicShopChild, ShopLimitPer } from '@/services/types/shop'

export const LIMIT_QTY_MIN = 1
export const LIMIT_QTY_MAX = 99

/** The server's words (PATCH /shop/products/:id). */
export const GRADES_PROBLEM = 'Choose from your school’s grades.'
export const LIMIT_PROBLEM = 'Choose how many, and whether it is per student or per family.'
/** Ours: "Only for certain grades" ticked with none chosen. */
export const NO_GRADE_CHOSEN = 'Choose at least one grade, or untick “Only for certain grades”.'
export const LIMIT_QTY_PROBLEM = 'Enter a number from 1 to 99.'

export const LIMIT_PER_CHOICES: readonly { value: ShopLimitPer; label: string }[] = [
  { value: 'student', label: 'per student' },
  { value: 'family', label: 'per family' },
]

/** "5", "JK": a grade as compared (a leading "Grade" and zeros don't matter, nor case). */
const gradeKey = (grade: string): string => {
  const g = grade.trim().replace(/^(grade|gr\.?)\s*/i, '').toUpperCase()
  return /^\d+$/.test(g) ? String(Number(g)) : g
}

export const sameGrade = (a: string | null | undefined, b: string | null | undefined): boolean =>
  Boolean(a && b && gradeKey(a) === gradeKey(b))

const isNumberGrade = (grade: string): boolean => /^\d+$/.test(gradeKey(grade))

/** How a grade reads on its own: "Grade 5", "JK". */
export const gradeWord = (grade: string): string => {
  const key = gradeKey(grade)
  if (/^\d+$/.test(key)) return `Grade ${key}`
  return key === 'JK' || key === 'SK' ? key : grade.trim()
}

// JK, SK, then 1 to 12: the rungs a run of grades climbs.
const LADDER = ['JK', 'SK', ...Array.from({ length: 12 }, (_, i) => String(i + 1))]
const rung = (grade: string): number => LADDER.indexOf(gradeKey(grade))

/** "a", "a and b", "a, b and c". */
export function joinAnd(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** The grades once each (whatever their case or "Grade" prefix), in school order: JK, SK, 1 … 12, then the rest. */
export function orderedGrades(grades: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>()
  const list: string[] = []
  for (const g of grades) {
    const t = (g ?? '').trim()
    if (!t || seen.has(gradeKey(t))) continue
    seen.add(gradeKey(t))
    list.push(t)
  }
  return list.sort((a, b) => {
    const [ra, rb] = [gradeRank(gradeKey(a)), gradeRank(gradeKey(b))]
    if (ra[0] !== rb[0]) return ra[0] - rb[0]
    return ra[1] < rb[1] ? -1 : ra[1] > rb[1] ? 1 : 0
  })
}

/**
 * How a set of grades reads: "Grade 5", "Grades 1 to 3", "Grades 1, 3 and
 * 5", "JK and SK", "JK to Grade 2". Three or more in a row read "to"; two in
 * a row are named both. Empty for none.
 */
export function gradePhrase(grades: readonly string[]): string {
  const list = orderedGrades(grades)
  if (list.length === 0) return ''
  const runs: string[][] = []
  for (const g of list) {
    const last = runs[runs.length - 1]
    const prev = last?.[last.length - 1]
    if (prev !== undefined && rung(prev) >= 0 && rung(g) === rung(prev) + 1) last.push(g)
    else runs.push([g])
  }
  // The runs of numbered grades read together: "Grades 1 to 3 and 5".
  const numbered = runs.filter((run) => run.every(isNumberGrade))
  const numberPhrase = (() => {
    if (numbered.length === 0) return null
    const items = numbered.flatMap((run) => (run.length >= 3 ? [`${gradeKey(run[0])} to ${gradeKey(run[run.length - 1])}`] : run.map(gradeKey)))
    return `${items.length === 1 && numbered[0].length === 1 ? 'Grade' : 'Grades'} ${joinAnd(items)}`
  })()
  if (numbered.length === runs.length) return numberPhrase ?? ''
  const items: string[] = []
  let placed = false
  for (const run of runs) {
    if (run.every(isNumberGrade)) {
      if (!placed && numberPhrase) items.push(numberPhrase)
      placed = true
    } else if (run.length >= 3) items.push(`${gradeWord(run[0])} to ${gradeWord(run[run.length - 1])}`)
    else items.push(...run.map(gradeWord))
  }
  return joinAnd(items)
}

/** "1 per student", "2 per family", or null without a limit. */
export const limitPhrase = (qty: number | null | undefined, per: ShopLimitPer | null | undefined): string | null =>
  typeof qty === 'number' && qty >= LIMIT_QTY_MIN && (per === 'student' || per === 'family') ? `${qty} per ${per}` : null

/**
 * The line under a product's price: "For Grades 1 to 3 · 1 per student",
 * "For JK and SK", "2 per family"; null when anyone can buy any number.
 */
export function limitLine(p: { grades?: readonly string[] | null; limitQty?: number | null; limitPer?: ShopLimitPer | null }): string | null {
  const grades = p.grades && p.grades.length > 0 ? `For ${gradePhrase(p.grades)}` : null
  const parts = [grades, limitPhrase(p.limitQty, p.limitPer)].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

/** The server's line when it sent one, else the same line from what the product carries (the grades, for a family). */
export const shownLimitLine = (p: { limitLine?: string | null; grades?: readonly string[] | null; limitQty?: number | null; limitPer?: ShopLimitPer | null }): string | null =>
  p.limitLine?.trim() || limitLine(p)

/** Limited by grade or by how many: only a signed-in parent can order it, naming the child each line is for. */
export const isLimited = (p: { grades?: readonly string[] | null; limitLine?: string | null; limitQty?: number | null }): boolean =>
  Boolean((p.grades && p.grades.length > 0) || p.limitLine || p.limitQty)

/** Whether a child's grade is one the product is for (every grade fits a product for everyone). */
export const gradeFits = (productGrades: readonly string[] | null | undefined, childGrade: string | null | undefined): boolean =>
  !productGrades || productGrades.length === 0 || productGrades.some((g) => sameGrade(g, childGrade))

/** The children a product is for. */
export const childrenFor = <C extends Pick<PublicShopChild, 'grade'>>(children: readonly C[], productGrades: readonly string[] | null | undefined): C[] =>
  children.filter((c) => gradeFits(productGrades, c.grade))

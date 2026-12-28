// The teacher home's "Needs you" list: work waiting for them, counted across
// their classes, each line leading to where most of it is. Built from what the
// dashboard already loads (classes-health) and the Classes home's to-review
// rows. Pure, unit-tested (needsYou.test.ts).

import { shortGrade } from '@/lib/gradeChips'
import type { ToReviewRow } from '@/services/types/classroom'
import type { ClassHealthRow } from '@/services/types/analytics'

export interface NeedsYouRow {
  key: 'review' | 'score' | 'publish' | 'missing'
  count: number
  label: string
  /** Where most of it is. */
  detail: string
  /** The item to open, or the class whose gradebook to open. */
  to: { classId: string; itemId?: string }
}

type Health = Pick<ClassHealthRow, 'classId' | 'grade' | 'subject' | 'ungradedAssessments' | 'unpublishedGraded' | 'missingCount'>
type Review = Pick<ToReviewRow, 'itemId' | 'classId' | 'classLabel' | 'title' | 'turnedInCount'>

const nameOf = (c: Health): string => `${shortGrade(c.grade)} ${c.subject}`
const most = <T,>(rows: readonly T[], count: (row: T) => number): T => rows.reduce((top, row) => (count(row) > count(top) ? row : top))
const total = <T,>(rows: readonly T[], count: (row: T) => number): number => rows.reduce((sum, row) => sum + count(row), 0)

/** "Gr 5 Math", or "17 of them in Gr 5 Math" when other classes have some too. */
const whereMost = (classes: readonly Health[], count: (c: Health) => number): { detail: string; classId: string } => {
  const some = classes.filter((c) => count(c) > 0)
  const top = most(some, count)
  return { detail: some.length === 1 ? nameOf(top) : `${count(top)} of them in ${nameOf(top)}`, classId: top.classId }
}

export function needsYou(classes: readonly Health[], review: readonly Review[]): NeedsYouRow[] {
  const rows: NeedsYouRow[] = []
  const waiting = review.filter((r) => r.turnedInCount > 0)
  if (waiting.length > 0) {
    const top = most(waiting, (r) => r.turnedInCount)
    const what = `${top.title}, ${top.classLabel}`
    rows.push({
      key: 'review',
      count: total(waiting, (r) => r.turnedInCount),
      label: 'turned in, ready to grade',
      detail: waiting.length === 1 ? what : `${top.turnedInCount} of them in ${what}`,
      to: { classId: top.classId, itemId: top.itemId },
    })
  }
  const add = (key: 'score' | 'publish' | 'missing', count: (c: Health) => number, label: (n: number) => string) => {
    const n = total(classes, count)
    if (n === 0) return
    const { detail, classId } = whereMost(classes, count)
    rows.push({ key, count: n, label: label(n), detail, to: { classId } })
  }
  add('score', (c) => c.ungradedAssessments, (n) => `${n === 1 ? 'assessment has' : 'assessments have'} no scores yet`)
  add('publish', (c) => c.unpublishedGraded, (n) => `graded ${n === 1 ? 'assessment' : 'assessments'} to publish to parents`)
  add('missing', (c) => c.missingCount, (n) => `${n === 1 ? 'score' : 'scores'} marked missing`)
  return rows
}

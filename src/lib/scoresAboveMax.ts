// Marks above their assessment's maximum. Typing one is refused, and so is
// lowering a maximum below marks already given (the server's SCORES_ABOVE_MAX),
// but an assessment saved before that check can still hold them: a project out
// of 20 edited to 10 counts its 19s as 190%. The gradebook says so.
// The app copies this file.

import type { ScoreStatus } from '@/lib/gradeEngine'

/** The server's code when a maximum would drop below a mark already given. */
export const SCORES_ABOVE_MAX = 'SCORES_ABOVE_MAX'

export interface AboveMax {
  assessmentId: string
  name: string
  max: number
  count: number
  highest: number
  /** Inside a category a mark stops at 100%; on its own it goes past it. */
  inCategory: boolean
}

interface AssessmentLike {
  assessmentId: string
  name: string
  maxScore?: number | string | null
  isParent?: boolean | null
  parentAssessmentId?: string | null
}

interface ScoreLike {
  assessment_id: string
  score: number | string | null
  status?: ScoreStatus | null
}

export function scoresAboveMax(assessments: AssessmentLike[], rows: ScoreLike[]): AboveMax[] {
  return assessments.flatMap((a) => {
    if (a.isParent) return []
    const max = Number(a.maxScore) || 100
    const above = rows
      .filter((r) => r.assessment_id === a.assessmentId && r.score != null && r.score !== '' && r.status !== 'excused')
      .map((r) => Number(r.score))
      .filter((score) => score > max)
    if (above.length === 0) return []
    return [{ assessmentId: a.assessmentId, name: a.name, max, count: above.length, highest: Math.max(...above), inCategory: Boolean(a.parentAssessmentId) }]
  })
}

/** "18 scores on In-Class Project are above its maximum of 10 (the highest is 20), so totals are too high." */
export function aboveMaxLine(a: AboveMax): string {
  const which =
    a.count === 1
      ? `1 score on ${a.name} is above its maximum of ${a.max} (it is ${a.highest})`
      : `${a.count} scores on ${a.name} are above its maximum of ${a.max} (the highest is ${a.highest})`
  const so = a.inCategory ? (a.count === 1 ? 'so it counts as full marks' : 'so each counts as full marks') : a.count === 1 ? "so that student's total is too high" : 'so totals are too high'
  return `${which}, ${so}.`
}

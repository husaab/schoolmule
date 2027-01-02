// The four JK/SK rating scales as the AI comment route reads them: what each
// letter means, and how a child rated mostly so is doing (the comment's tone).
// The words are the reports' own (reportkit/defaults/scales), so a comment
// never says something else than the letter printed beside it.

import { SCALES } from '@/reportkit/defaults/scales'
import type { RatingScale } from '@/reportkit/types'

interface CommentScale {
  scale: RatingScale
  /** Doing what is expected, or better. */
  strong: string[]
  /** On the way: counts as half a strong rating. */
  steady: string[]
  /** Needs help. */
  concern: string[]
  /** Says nothing about the child: not taught, or not assessed yet. */
  unrated: string[]
}

/** By the `ratingScale` the JK and SK gradebooks send, on the web and in the app. */
const COMMENT_SCALES: Record<string, CommentScale> = {
  DBIN: { scale: SCALES.jkProgress, strong: ['D'], steady: [], concern: ['I'], unrated: ['N'] },
  BGDVNI: { scale: SCALES.jkCard, strong: ['DV'], steady: [], concern: ['NI'], unrated: [] },
  EGSNINA: { scale: SCALES.skProgress, strong: ['E', 'G'], steady: ['S'], concern: ['NI'], unrated: ['NA'] },
  EPDVEMNI: { scale: SCALES.skCard, strong: ['E', 'P'], steady: ['DV'], concern: ['NI'], unrated: ['N/A'] },
}

/** null for a scale no gradebook uses. */
export const commentScale = (ratingScale: unknown): CommentScale | null =>
  typeof ratingScale === 'string' && Object.hasOwn(COMMENT_SCALES, ratingScale) ? COMMENT_SCALES[ratingScale] : null

/** "E (Excellent), G (Good), …" */
export const scaleLegend = ({ scale }: CommentScale): string => scale.levels.map((l) => `${l.code} (${l.label})`).join(', ')

/** "E, G, S, NI, NA" */
export const scaleCodes = ({ scale }: CommentScale): string => scale.levels.map((l) => l.code).join(', ')

/** What a letter means; '' when nothing is picked. */
export const ratingLabel = ({ scale }: CommentScale, rating: string): string =>
  scale.levels.find((l) => l.code === rating)?.label ?? rating

export function toneGuidance(scale: CommentScale, ratings: string[]): string {
  const rated = ratings.filter((r) => r && !scale.unrated.includes(r))
  if (rated.length === 0) {
    return 'The student has not yet been assessed in most areas. Use a neutral, forward-looking tone that focuses on goals and expectations for the coming period.'
  }
  const count = (codes: string[]) => rated.filter((r) => codes.includes(r)).length
  const strong = count(scale.strong)
  const doingWell = (strong + count(scale.steady) / 2) / rated.length

  if (doingWell >= 0.7) {
    return 'The student is progressing well in this area. Use a celebratory, encouraging tone. Highlight specific strengths and encourage continued growth.'
  }
  if (doingWell >= 0.4) {
    return 'The student shows mixed progress in this area. Use a balanced, supportive tone. Acknowledge strengths while gently identifying areas for growth with specific suggestions.'
  }
  if (count(scale.concern) > strong) {
    return "The student needs additional support in this area. Use a caring, constructive tone. Focus on encouragement, concrete next steps, and express confidence in the child's ability to grow. Avoid negative language."
  }
  return 'The student is making early progress in this area. Use an encouraging, patient tone. Highlight emerging skills and suggest ways families can support continued development.'
}

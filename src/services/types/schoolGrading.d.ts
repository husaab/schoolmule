// services/types/schoolGrading.d.ts
// /api/grading: how a school grades (Admin Panel → Grading). What the
// settings mean is reportkit/grading; these are the API's own shapes.

import type { GradingProblem, KindergartenGrade, SchoolGrading } from '@/reportkit/grading'
import type { DocType } from '@/reportkit/types'

/** 'JK:progress_report' */
export type RatingsKey = `${KindergartenGrade}:${DocType}`

export interface KindergartenFacts {
  jkStudents: number
  skStudents: number
  jkProgressSkills: number
  jkCardSkills: number
  skProgressSkills: number
  skCardSkills: number
}

export interface GradingPageData {
  grading: SchoolGrading
  /** null until someone at the school has saved it. */
  savedAt: string | null
  savedBy: string | null
  /** The earlier year this year's grading comes from; null when it is this year's own, or the one the school started with. */
  fromYear: string | null
  /** How many of this year's skill ratings have each code. */
  ratingsInUse: Partial<Record<RatingsKey, Record<string, number>>>
  kindergarten: KindergartenFacts
}

/** A rating teachers gave that the new scale doesn't have. */
export interface RatingOrphan {
  grade: KindergartenGrade
  documentType: DocType
  rating: string
  count: number
}

/** What each of them becomes; null takes the rating away. */
export type RatingReplacements = Partial<Record<RatingsKey, Record<string, string | null>>>

/** `data` of a refused save: what the page shows instead of a failure. */
export interface GradingRefusal {
  problems?: GradingProblem[]
  orphans?: RatingOrphan[]
}

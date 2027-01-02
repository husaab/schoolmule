// src/lib/skillRatings.ts
// The ratings a JK or SK teacher can give a skill, as the gradebook shows them
// and as the AI comment route is told about them (skillRatings.test.ts). What
// they are is the school's own (Admin Panel → Grading, reportkit/grading).

import { ratingOf, ratingOptions, startingGrading, toneOfPercent, type KindergartenGrade, type RatingOption, type RatingTone, type SchoolGrading } from '@/reportkit/grading'
import type { DocType } from '@/reportkit/types'

/** 'percent', or what there is to pick from. */
export type SkillRatings = 'percent' | RatingOption[]

export const skillRatingsOf = (g: SchoolGrading, grade: KindergartenGrade, docType: DocType): SkillRatings =>
  ratingOf(g, grade, docType).kind === 'percent' ? 'percent' : ratingOptions(g, grade, docType)

/** "D / B / I / N", or "0 to 100%". */
export const skillRatingsLine = (r: SkillRatings): string => (r === 'percent' ? '0 to 100%' : r.map((o) => o.value).join(' / '))

/** What was typed for a percentage: digits, 100 at most; '' clears it. null: keep what was there. */
export function typedRating(text: string): string | null {
  const digits = text.replace(/\D/g, '')
  if (digits === '') return ''
  const n = Number(digits)
  return n <= 100 ? String(n) : null
}

/** A rating given before the school changed its scale: still shown, so nobody takes it for a blank. */
export const isOffScale = (value: string, r: SkillRatings): boolean =>
  value !== '' && (r === 'percent' ? !/^(100|\d{1,2})$/.test(value) : !r.some((o) => o.value === value))

// ── the AI comment ────────────────────────────────────────────

/** The `ratingScale` older gradebooks send instead of the school's ratings: the scales every school had. */
const BEFORE: Record<string, [KindergartenGrade, DocType]> = {
  DBIN: ['JK', 'progress_report'],
  BGDVNI: ['JK', 'report_card'],
  EGSNINA: ['SK', 'progress_report'],
  EPDVEMNI: ['SK', 'report_card'],
}

const TONES: RatingTone[] = ['strong', 'steady', 'starting', 'concern', 'unrated']
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** The ratings a comment request names; null when it names none the route can use. */
export function requestedRatings(ratings: unknown, ratingScale: unknown): SkillRatings | null {
  if (ratings === 'percent') return 'percent'
  if (Array.isArray(ratings)) {
    const options = ratings.slice(0, 25).flatMap((o): RatingOption[] => {
      const value = text(o?.value, 24)
      return value ? [{ value, label: text(o?.label, 60), tone: TONES.includes(o?.tone) ? o.tone : 'steady' }] : []
    })
    return options.length > 0 ? options : null
  }
  if (typeof ratingScale !== 'string' || !Object.hasOwn(BEFORE, ratingScale)) return null
  return skillRatingsOf(startingGrading(), ...BEFORE[ratingScale])
}

/** "E (Excellent), G (Good), …" */
export const ratingsLegend = (r: SkillRatings): string =>
  r === 'percent' ? 'a percentage from 0 to 100' : r.map((o) => (o.label ? `${o.value} (${o.label})` : o.value)).join(', ')

/** What the comment must not say. */
export const ratingsToLeaveOut = (r: SkillRatings): string => (r === 'percent' ? 'any percentage' : `the rating codes (${r.map((o) => o.value).join(', ')})`)

/** A rating in words; '' when nothing was picked. */
export const ratingWords = (r: SkillRatings, value: string): string => {
  if (r === 'percent') return value && !isOffScale(value, r) ? `${value}%` : value
  return r.find((o) => o.value === value)?.label || value
}

/** How a child with these ratings is doing, as the comment's tone. */
export function toneGuidance(r: SkillRatings, ratings: string[]): string {
  const toneOf = (value: string): RatingTone =>
    isOffScale(value, r) ? 'starting' : r === 'percent' ? toneOfPercent(Number(value)) : r.find((o) => o.value === value)!.tone
  const tones = ratings.filter(Boolean).map(toneOf).filter((t) => t !== 'unrated')
  if (tones.length === 0) {
    return 'The student has not yet been assessed in most areas. Use a neutral, forward-looking tone that focuses on goals and expectations for the coming period.'
  }
  const count = (tone: RatingTone) => tones.filter((t) => t === tone).length
  const doingWell = (count('strong') + count('steady') / 2) / tones.length

  if (doingWell >= 0.7) {
    return 'The student is progressing well in this area. Use a celebratory, encouraging tone. Highlight specific strengths and encourage continued growth.'
  }
  if (doingWell >= 0.4) {
    return 'The student shows mixed progress in this area. Use a balanced, supportive tone. Acknowledge strengths while gently identifying areas for growth with specific suggestions.'
  }
  if (count('concern') > count('strong')) {
    return "The student needs additional support in this area. Use a caring, constructive tone. Focus on encouragement, concrete next steps, and express confidence in the child's ability to grow. Avoid negative language."
  }
  return 'The student is making early progress in this area. Use an encouraging, patient tone. Highlight emerging skills and suggest ways families can support continued development.'
}

// src/lib/skProgressComments.ts
// The SK progress report's "Strengths/Next Steps for Improvement" rows, as on
// Al Haadi's paper template; a school with the neutral wording has the six that
// aren't about the faith (skProgressRows). They are saved as SK progress-report comments
// keyed by `key` (sk_progress_report_comments.section_type), and the PDF
// prints them in this order: schoolmule-backend's
// templates/kindergartenProgressComments.js keeps the same list and rule.

import type { ReportWording } from '@/reportkit/types'

/** Which rated standards a row's AI comment is written from. */
interface RowSource {
  /** Lowercase text the subject's name contains. */
  subject: string
  /** Only the subject's standards whose name matches (all when absent). */
  standard?: RegExp
}

export interface SKProgressCommentRow {
  key: string
  label: string
  caption?: string
  /** Only for a school with the Islamic wording, or where something is already written in it. */
  islamic?: boolean
  sources: RowSource[]
}

export const SK_PROGRESS_COMMENT_ROWS: readonly SKProgressCommentRow[] = [
  {
    key: 'language_arts',
    label: 'Language Arts',
    caption: 'Reading, Writing, Oral communication, Media Literacy',
    sources: [{ subject: 'language' }, { subject: 'literacy' }],
  },
  { key: 'mathematics', label: 'Mathematics', sources: [{ subject: 'math' }] },
  { key: 'science', label: 'Science', sources: [{ subject: 'science' }] },
  { key: 'social_studies', label: 'Social Studies', sources: [{ subject: 'social' }] },
  { key: 'quran', label: 'Quran', islamic: true, sources: [{ subject: 'quran', standard: /surah|quran|participation/i }] },
  { key: 'arabic', label: 'Arabic', islamic: true, sources: [{ subject: 'arabic', standard: /arabic|participation/i }] },
  { key: 'islamic_studies', label: 'Islamic Studies', islamic: true, sources: [{ subject: 'islamic' }] },
  { key: 'creativity', label: 'Creativity', sources: [{ subject: 'creativ' }] },
  { key: 'french', label: 'French', sources: [{ subject: 'french' }] },
]

/**
 * The rows a teacher writes, which are the ones that print. A row something is
 * saved in always shows, whatever the wording, and stays while it is being
 * cleared (`comments` holds only what was saved or typed).
 */
export const skProgressRows = (wording: ReportWording, comments: Record<string, string | null | undefined> = {}): SKProgressCommentRow[] =>
  SK_PROGRESS_COMMENT_ROWS.filter((row) => wording === 'islamic' || !row.islamic || typeof comments[row.key] === 'string')

interface SubjectLike {
  name: string
  standards: { standardId: string; name: string; description?: string | null }[]
}

export interface RatedStandard {
  name: string
  rating: string
  description?: string
}

/**
 * The rated standards behind one row (what its AI comment is written from),
 * each standard once, in subject order. Empty when nothing it covers is rated.
 */
export function ratedStandardsForRow(
  row: SKProgressCommentRow,
  subjects: readonly SubjectLike[],
  ratings: Record<string, string>,
): RatedStandard[] {
  const seen = new Set<string>()
  const out: RatedStandard[] = []
  for (const subject of subjects) {
    const name = subject.name.toLowerCase()
    const matching = row.sources.filter((src) => name.includes(src.subject))
    if (matching.length === 0) continue
    for (const standard of subject.standards) {
      const rating = ratings[standard.standardId]
      if (!rating || seen.has(standard.standardId)) continue
      if (!matching.some((src) => !src.standard || src.standard.test(standard.name))) continue
      seen.add(standard.standardId)
      out.push({ name: standard.name, rating, description: standard.description || undefined })
    }
  }
  return out
}

// src/lib/commentRules.ts
// The school's rules for the comments teachers write on report cards and
// progress reports: word limits, the review lock, and (progress reports)
// every field before the feedback saves.
//
// Limits (grades 1-8). A comment over the maximum is not saved until it is
// shortened. A comment under the minimum saves as a draft and counts as not
// finished. Blank is always allowed.
//
// Lock. The office locks a term's comments (or one class's) to review them;
// teachers can then read but not change them. Whoever holds School setup
// still can.
//
// Every field (progress reports, grades 1-8). On unless the school turns it
// off: a student's feedback saves only once Core Standards, Work Habits,
// Behavior and the comment are all filled in (a goals-and-comment class: its
// rating and the comment). Clearing every field still saves.
//
// The server enforces all three (409 COMMENTS_LOCKED, 400 COMMENT_TOO_LONG,
// 400 FEEDBACK_INCOMPLETE; services/reportComments/complete.js is its twin of
// the fields check); this file is what the pages say and count.
// Platform-neutral: the app copies it verbatim. Pure, unit-tested
// (commentRules.test.ts).

export type CommentKind = 'report_card' | 'progress_report'

export interface CommentLimits {
  /** Fewest words a finished comment has; null for no minimum. */
  minWords: number | null
  /** Most words a comment may have; null for no maximum. */
  maxWords: number | null
}

export interface CommentRule extends CommentLimits {
  locked: boolean
  /** What locked (or reopened) it: the whole term, or this class on its own. */
  lockScope: 'term' | 'class' | null
  /** Feedback saves only with every field filled in (progress reports, grades 1-8; false elsewhere). */
  requireComplete: boolean
}

/** What a class's comment pages work under (GET /report-comments/class/:classId). */
export interface ClassCommentRules {
  reportCard: CommentRule
  progressReport: CommentRule
  /** The signed-in person reviews comments, so a lock doesn't stop them. */
  canEditLocked: boolean
}

/** No limits, not locked: what a page assumes until the rules have loaded. */
export const OPEN_RULE: CommentRule = { minWords: null, maxWords: null, locked: false, lockScope: null, requireComplete: false }
export const OPEN_RULES: ClassCommentRules = { reportCard: OPEN_RULE, progressReport: OPEN_RULE, canEditLocked: false }

export const COMMENTS_LOCKED = 'COMMENTS_LOCKED'
export const COMMENT_TOO_LONG = 'COMMENT_TOO_LONG'
export const FEEDBACK_INCOMPLETE = 'FEEDBACK_INCOMPLETE'
/** The most words a limit can be set to. */
export const MAX_WORDS_CEILING = 2000

export const KIND_NAME: Record<CommentKind, string> = {
  report_card: 'Report card comments',
  progress_report: 'Progress report comments',
}

// ── Counting ────────────────────────────────────────────────────────────────

// A word is a run of anything that is not whitespace. The whitespace set is
// spelled out so the server (utils/wordCount.js, and its SQL twin) counts the
// same words.
const WORD = /[^ \t\n\r\f\v ]+/g

export function countWords(text: string | null | undefined): number {
  return typeof text === 'string' ? (text.match(WORD) ?? []).length : 0
}

const plural = (n: number, word = 'word') => `${n} ${word}${n === 1 ? '' : 's'}`

export type WordState = 'empty' | 'short' | 'ok' | 'over'

/** Where a comment stands against the limits. */
export function wordState(text: string | null | undefined, limits: CommentLimits): WordState {
  const words = countWords(text)
  if (words === 0) return 'empty'
  if (limits.maxWords !== null && words > limits.maxWords) return 'over'
  if (limits.minWords !== null && words < limits.minWords) return 'short'
  return 'ok'
}

/** Over the maximum. */
export const exceedsMax = (text: string | null | undefined, limits: Pick<CommentLimits, 'maxWords'>): boolean =>
  limits.maxWords !== null && countWords(text) > limits.maxWords

/**
 * Held back: over the maximum and not the comment that is already saved. A
 * comment saved before the limit (or before it was lowered) stays saved, and
 * the ratings beside it still save, until the teacher changes it; then it has
 * to fit. The server draws the same line.
 */
export const heldForLength = (
  text: string | null | undefined,
  saved: string | null | undefined,
  limits: Pick<CommentLimits, 'maxWords'>,
): boolean => exceedsMax(text, limits) && (text ?? '') !== (saved ?? '')

/** Written and within the limits: the comment counts as done. */
export const commentFinished = (text: string | null | undefined, limits: CommentLimits): boolean =>
  wordState(text, limits) === 'ok'

export const hasLimits = (limits: CommentLimits): boolean => limits.minWords !== null || limits.maxWords !== null

/** What the AI comment routes are sent so a draft aims inside the limits: nothing when the school has set none. */
export const aiLimitsPayload = (limits: CommentLimits): Partial<CommentLimits> =>
  hasLimits(limits) ? { minWords: limits.minWords, maxWords: limits.maxWords } : {}

/** The range in a few words: "50 to 120 words", "at least 50 words", "at most 120 words". Null when there is none. */
export function limitRange(limits: CommentLimits): string | null {
  const { minWords: min, maxWords: max } = limits
  if (min !== null && max !== null) return min === max ? `exactly ${plural(min)}` : `${min} to ${plural(max)}`
  if (min !== null) return `at least ${plural(min)}`
  if (max !== null) return `at most ${plural(max)}`
  return null
}

/** What happens outside the range, in a sentence each. Empty when there are no limits. */
export function limitConsequences(limits: CommentLimits): string[] {
  const lines: string[] = []
  if (limits.maxWords !== null) lines.push(`A comment over ${plural(limits.maxWords)} isn't saved until it is shortened.`)
  if (limits.minWords !== null) lines.push(`A comment under ${plural(limits.minWords)} is saved, and counts as not finished.`)
  return lines
}

/**
 * The line under a comment box: how many words, and what is needed. `saved`
 * is the comment as saved: one over the limit that is still the saved text was
 * written before the limit, so it is saved, and is asked to be shortened.
 */
export function wordCountLine(
  text: string | null | undefined,
  limits: CommentLimits,
  saved?: string | null,
): { state: WordState; text: string } {
  const words = countWords(text)
  const state = wordState(text, limits)
  const range = limitRange(limits)
  if (state === 'over') {
    const over = `${plural(words)}: ${plural(words - (limits.maxWords as number))} over the limit of ${limits.maxWords}.`
    return heldForLength(text, saved, limits)
      ? { state, text: `${over} Not saved until it is shortened.` }
      : { state, text: `${over} It was saved before the limit: please shorten it.` }
  }
  if (state === 'short') {
    return { state, text: `${plural(words)}: ${plural((limits.minWords as number) - words, 'more word')} to reach the minimum of ${limits.minWords}.` }
  }
  if (state === 'empty') return { state, text: range ? `No comment yet. Limit: ${range}.` : '' }
  return { state, text: range ? `${plural(words)}. Limit: ${range}.` : plural(words) }
}

// ── Every field (progress reports) ──────────────────────────────────────────

export type ProgressField = 'coreStandards' | 'workHabit' | 'behavior' | 'comment'
export type ProgressEntry = Partial<Record<ProgressField, string | null>>

const ALL_PROGRESS_FIELDS: readonly ProgressField[] = ['coreStandards', 'workHabit', 'behavior', 'comment']
// A goals-and-comment class asks for one rating (stored as work habits) and the comment.
const COMMENTS_ONLY_FIELDS: readonly ProgressField[] = ['workHabit', 'comment']

/** The fields a class's progress report feedback asks for. */
export const requiredProgressFields = (commentsOnly: boolean): readonly ProgressField[] =>
  commentsOnly ? COMMENTS_ONLY_FIELDS : ALL_PROGRESS_FIELDS

const isFilled = (field: ProgressField, value: string | null | undefined): boolean =>
  field === 'comment' ? countWords(value) > 0 : typeof value === 'string' && value.trim() !== ''

/** The required fields this entry leaves blank, in the page's order. */
export const missingProgressFields = (entry: ProgressEntry | null | undefined, commentsOnly: boolean): ProgressField[] =>
  requiredProgressFields(commentsOnly).filter((f) => !isFilled(f, entry?.[f]))

/** Some of the required fields are filled in and some are not (all blank is a cleared entry). */
export function progressIncomplete(entry: ProgressEntry | null | undefined, commentsOnly: boolean): boolean {
  const missing = missingProgressFields(entry, commentsOnly).length
  return missing > 0 && missing < requiredProgressFields(commentsOnly).length
}

/** Held back: the school requires every field and only some are filled in. The server draws the same line. */
export const heldForIncomplete = (
  entry: ProgressEntry | null | undefined,
  rule: Pick<CommentRule, 'requireComplete'>,
  commentsOnly: boolean,
): boolean => rule.requireComplete && progressIncomplete(entry, commentsOnly)

const FIELD_WORDS: Record<ProgressField, string> = {
  coreStandards: 'Core Standards',
  workHabit: 'Work Habits',
  behavior: 'Behavior',
  comment: 'a comment',
}

const listWords = (words: string[]): string =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`

/** What is still needed, in words: "Behavior and a comment"; "a rating" in a goals-and-comment class. */
export const missingFieldsText = (missing: readonly ProgressField[], commentsOnly: boolean): string =>
  listWords(missing.map((f) => (commentsOnly && f === 'workHabit' ? 'a rating' : FIELD_WORDS[f])))

/** The line beside a held entry: "Not saved: still needs Behavior and a comment." */
export const incompleteLine = (missing: readonly ProgressField[], commentsOnly: boolean): string =>
  `Not saved: still needs ${missingFieldsText(missing, commentsOnly)}.`

/** The notice above the progress report comments when every field is required. */
export function requiredNotice(commentsOnly: boolean): { title: string; body: string } {
  return {
    title: 'Every field is required',
    body: commentsOnly
      ? "A student's feedback saves once the rating and the comment are both filled in. Until then it stays here, marked Not saved."
      : "A student's feedback saves once Core Standards, Work Habits, Behavior and the comment are all filled in. Until then it stays here, marked Not saved.",
  }
}

// ── The lock ────────────────────────────────────────────────────────────────

/** The page is read-only for this person: locked, and they don't review. */
export const isReadOnly = (rule: CommentRule, canEditLocked: boolean): boolean => rule.locked && !canEditLocked

/** The notice over a locked page, worded for who is reading it. Null when it is open. */
export function lockNotice(kind: CommentKind, rule: CommentRule, canEditLocked: boolean): { title: string; body: string } | null {
  if (!rule.locked) return null
  const what = KIND_NAME[kind]
  const where = rule.lockScope === 'class' ? 'for this class' : 'for this term'
  if (canEditLocked) {
    return {
      title: `${what} are locked ${where}`,
      body: 'Teachers can read them but not change them. You can still edit, and reopen them from Report templates → Comments.',
    }
  }
  return {
    title: `${what} are locked ${where}`,
    body: "The school is reviewing them, so they can't be changed right now. If something needs fixing, ask the office to reopen this class.",
  }
}

// ── Setting the limits (the admin form) ─────────────────────────────────────

export interface LimitsDraft {
  minWords: string
  maxWords: string
}

export const limitsDraft = (limits: CommentLimits): LimitsDraft => ({
  minWords: limits.minWords === null ? '' : String(limits.minWords),
  maxWords: limits.maxWords === null ? '' : String(limits.maxWords),
})

const readEnd = (raw: string): number | null | 'bad' => {
  const text = raw.trim()
  if (text === '') return null
  if (!/^\d+$/.test(text)) return 'bad'
  const n = Number(text)
  return n >= 1 && n <= MAX_WORDS_CEILING ? n : 'bad'
}

/** What was typed, as limits to save, or what is wrong with it. Blank means no limit. */
export function readLimits(draft: LimitsDraft): { value: CommentLimits } | { error: string } {
  const min = readEnd(draft.minWords)
  const max = readEnd(draft.maxWords)
  if (min === 'bad' || max === 'bad') return { error: `Use whole numbers from 1 to ${MAX_WORDS_CEILING}, or leave a box blank for no limit.` }
  if (min !== null && max !== null && min > max) return { error: "The minimum can't be more than the maximum." }
  return { value: { minWords: min, maxWords: max } }
}

export const sameLimits = (a: CommentLimits, b: CommentLimits): boolean => a.minWords === b.minWords && a.maxWords === b.maxWords

// ── A class in the review list ──────────────────────────────────────────────

export interface ClassCommentStanding {
  locked: boolean
  /** This class's own exception to its term, if it has one. */
  exception: 'locked' | 'open' | null
  students: number
  /** Null for JK and SK: their comments are not counted by class. */
  written: number | null
  tooShort: number | null
  tooLong: number | null
}

/** "22 of 24 written · 2 under the minimum · 1 over the maximum", or null where nothing is counted. */
export function standingLine(s: ClassCommentStanding): string | null {
  if (s.written === null) return null
  if (s.students === 0) return 'No students'
  const parts = [`${s.written} of ${s.students} written`]
  if (s.tooShort) parts.push(`${s.tooShort} under the minimum`)
  if (s.tooLong) parts.push(`${s.tooLong} over the maximum`)
  return parts.join(' · ')
}

/** Everyone has a comment and none is outside the limits. */
export const standingDone = (s: ClassCommentStanding): boolean =>
  s.written !== null && s.students > 0 && s.written === s.students && !s.tooShort && !s.tooLong

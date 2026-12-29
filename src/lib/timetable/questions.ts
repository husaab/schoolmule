// The read's questions. Unanswered ones take their first option when the person builds. Pure: the app copies this file.

import type { ReadResult, SetupPatch } from './types'

/** Questions still open that have an option to pick, in the order they were asked. */
export function unansweredQuestionIds(readResult: ReadResult | null, answers: Record<string, number>): string[] {
  if (!readResult) return []
  return readResult.questions.filter((q) => q.options.length > 0 && !(q.id in answers)).map((q) => q.id)
}

/** The patches that answer every open question with its first option ("my suggestion"). */
export function applyDefaultAnswers(readResult: ReadResult | null, answers: Record<string, number>): SetupPatch[] {
  const open = new Set(unansweredQuestionIds(readResult, answers))
  return (readResult?.questions ?? []).filter((q) => open.has(q.id)).map((q) => q.options[0].patch)
}

// The read's questions. Unanswered ones take their first option when the person builds. Pure: the app copies this file.
//
// A question's patches were written against the setup the read returned, and they point at things by
// position ("/activities/3/perWeek"). Hand edits and other answers move things about, so before an answer
// is applied its patch is moved onto the setup on screen (rebasePatch: each position follows the same
// item, by id or by value). Answers therefore apply in any order. A question whose patch can't be moved,
// because what it points at is gone, is retired: it is not asked, not defaulted, and marks nothing.

import { PatchError, applyPatch, rebasePatch } from './patch'
import type { ReadResult, SetupPatch, TimetableSetup } from './types'

type Question = ReadResult['questions'][number]

/** A patch written for `readSetup`, moved onto `setup`; null when it no longer fits there. */
export function rebasedAnswer(patch: SetupPatch, readSetup: TimetableSetup, setup: TimetableSetup): SetupPatch | null {
  try {
    return rebasePatch(patch, readSetup, setup)
  } catch (err) {
    if (err instanceof PatchError) return null
    throw err
  }
}

/** Whether a patch written for `readSetup` can still be applied to `setup`, once moved onto it. */
export function patchStillFits(patch: SetupPatch, readSetup: TimetableSetup, setup: TimetableSetup): boolean {
  return rebasedAnswer(patch, readSetup, setup) !== null
}

const fits = (q: Question, readSetup: TimetableSetup, setup: TimetableSetup) =>
  q.options.every((o) => patchStillFits(o.patch, readSetup, setup))

const unanswered = (readResult: ReadResult | null, answers: Record<string, number>): Question[] =>
  (readResult?.questions ?? []).filter((q) => q.options.length > 0 && !(q.id in answers))

/** Questions not yet answered that have an option to pick, in the order they were asked. */
export function unansweredQuestionIds(readResult: ReadResult | null, answers: Record<string, number>): string[] {
  return unanswered(readResult, answers).map((q) => q.id)
}

/** Unanswered questions whose options no longer fit the setup on screen. */
export function retiredQuestionIds(readResult: ReadResult | null, answers: Record<string, number>, setup: TimetableSetup): string[] {
  if (!readResult) return []
  return unanswered(readResult, answers).filter((q) => !fits(q, readResult.setup, setup)).map((q) => q.id)
}

/** Unanswered questions that can still be answered. */
export function openQuestionIds(readResult: ReadResult | null, answers: Record<string, number>, setup: TimetableSetup): string[] {
  if (!readResult) return []
  return unanswered(readResult, answers).filter((q) => fits(q, readResult.setup, setup)).map((q) => q.id)
}

/** Each question that takes its first option on build, in order, with its patch moved onto the setup
 * the ones before it leave. One that no longer fits is skipped, never blocking the build. */
function defaults(readResult: ReadResult, answers: Record<string, number>, setup: TimetableSetup): { id: string; patch: SetupPatch }[] {
  const out: { id: string; patch: SetupPatch }[] = []
  let now = setup
  for (const q of unanswered(readResult, answers)) {
    const patch = rebasedAnswer(q.options[0].patch, readResult.setup, now)
    if (!patch) continue
    now = applyPatch(now, patch)
    out.push({ id: q.id, patch })
  }
  return out
}

/** The questions that take their first option on build, in order. */
export function defaultAnswerIds(readResult: ReadResult | null, answers: Record<string, number>, setup: TimetableSetup): string[] {
  return readResult ? defaults(readResult, answers, setup).map((d) => d.id) : []
}

/** The patches that answer every open question with its first option ("my suggestion"). With `setup`,
 * only those that still fit it, each moved onto the setup the ones before it leave. */
export function applyDefaultAnswers(readResult: ReadResult | null, answers: Record<string, number>, setup?: TimetableSetup): SetupPatch[] {
  if (!readResult) return []
  if (setup) return defaults(readResult, answers, setup).map((d) => d.patch)
  return unanswered(readResult, answers).map((q) => q.options[0].patch)
}

/** What the open questions are about: each rule's question (the rule shows "Answer"), and the lessons
 * waiting on one (a dashed outline). Answered and retired questions mark nothing. */
export function questionMarks(
  readResult: ReadResult | null,
  answers: Record<string, number>,
  setup: TimetableSetup,
): { rules: Map<string, string>; activityIds: Set<string> } {
  const rules = new Map<string, string>()
  const activityIds = new Set<string>()
  const open = new Set(openQuestionIds(readResult, answers, setup))
  for (const q of readResult?.questions ?? []) {
    if (!open.has(q.id)) continue
    if (q.ruleId && !rules.has(q.ruleId)) rules.set(q.ruleId, q.id)
    for (const id of q.activityIds ?? []) activityIds.add(id)
  }
  return { rules, activityIds }
}

// The read's questions. Unanswered ones take their first option when the person builds. Pure: the app copies this file.
//
// A question's patches were written against the setup the read returned, and they point at things by
// position ("/activities/3/perWeek"). Hand edits can move what sits at a position, so before an answer is
// applied each position must still hold the same thing it held then. A question whose patches no longer
// fit is retired: it is not asked, not defaulted, and marks nothing.

import { PatchError, applyPatch } from './patch'
import type { ReadResult, SetupPatch, TimetableSetup } from './types'

type Question = ReadResult['questions'][number]

const segments = (path: string): string[] =>
  path === '' ? [] : path.slice(1).split('/').map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'))

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The same thing: the same id when it has one, else the same value. */
function same(then: unknown, now: unknown): boolean {
  if (isObject(then) && typeof then.id === 'string') return isObject(now) && now.id === then.id
  return JSON.stringify(then) === JSON.stringify(now)
}

/** Every position along `path` holds in `now` what it held in `then`. */
function pathHolds(path: string, then: unknown, now: unknown): boolean {
  let a = then
  let b = now
  for (const seg of segments(path)) {
    if (Array.isArray(a)) {
      if (seg === '-') return true
      const i = Number(seg)
      if (!Number.isInteger(i) || i < 0 || i >= a.length) return true // past the end: applying decides
      if (!Array.isArray(b) || !same(a[i], b[i])) return false
      a = a[i]
      b = b[i]
    } else if (isObject(a)) {
      a = a[seg]
      b = isObject(b) ? b[seg] : undefined
      if (a === undefined) return true
    } else {
      return true
    }
  }
  return true
}

/** Whether a patch written for `readSetup` still points at the same things in `setup`, step by step
 * (each step is checked after the ones before it), and applies. */
export function patchStillFits(patch: SetupPatch, readSetup: TimetableSetup, setup: TimetableSetup): boolean {
  let then = readSetup
  let now = setup
  try {
    for (const op of patch) {
      if (!pathHolds(op.path, then, now)) return false
      then = applyPatch(then, [op])
      now = applyPatch(now, [op])
    }
  } catch (err) {
    if (err instanceof PatchError) return false
    throw err
  }
  return true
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

/** The questions that take their first option on build, in order. Each is checked against the setup the
 * ones before it leave, and one that no longer fits is skipped, never blocking the build. */
export function defaultAnswerIds(readResult: ReadResult | null, answers: Record<string, number>, setup: TimetableSetup): string[] {
  if (!readResult) return []
  const out: string[] = []
  let now = setup
  for (const q of unanswered(readResult, answers)) {
    const patch = q.options[0].patch
    if (!patchStillFits(patch, readResult.setup, now)) continue
    now = applyPatch(now, patch)
    out.push(q.id)
  }
  return out
}

/** The patches that answer every open question with its first option ("my suggestion"). With `setup`,
 * only those that still fit it, as defaultAnswerIds picks them. */
export function applyDefaultAnswers(readResult: ReadResult | null, answers: Record<string, number>, setup?: TimetableSetup): SetupPatch[] {
  const ids = setup ? defaultAnswerIds(readResult, answers, setup) : unansweredQuestionIds(readResult, answers)
  return ids.map((id) => readResult!.questions.find((q) => q.id === id)!.options[0].patch)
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

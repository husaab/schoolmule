// The generator's steps after Check: what a build answered, where that takes the person, and the
// backend's workspace, saved-timetable and share replies read into the shapes the screens use.
// Readers are forgiving (camelCase or snake_case, a wrapper or not) because those replies are still
// loosely typed. Pure: the app copies this file.

import { PatchError, applyPatch } from './patch'
import { FREE_RUNS } from './swapUi'
import type { SetupDay, SetupPatch, TimetableSession, TimetableSetup } from './types'

export type FlowOption = {
  index: number
  scheduleId: string
  title: string
  meta?: unknown
  sessions: TimetableSession[]
  metrics?: unknown
}

export type FlowRun = { id: string; options: FlowOption[] }

export interface Fix {
  id: string
  title: string
  detail: string
  patch: SetupPatch
}

export interface Cause {
  text: string
  /** Drawn as bars by causeBars (nothingFits.ts). */
  numbers?: unknown
}

export interface Explanation {
  causes: Cause[]
  fixes: Fix[]
}

/** One line under "Left out": `text` is the backend's own, such as "9 French lessons for Grade 7". */
export interface LeftOut {
  activityId: string
  groupId: string
  count: number
  text: string
}

/**
 * Nothing fits, free page only: the week with the most lessons placed and every Must kept. To look
 * at only. It is never saved, never counted and never a run, an option or a scheduleId. `best` is
 * true when the solver proved it the closest possible.
 */
export interface Closest {
  sessions: TimetableSession[]
  unplaced: LeftOut[]
  placedCount: number
  unplacedCount: number
  best: boolean
}

export type BuildFailReason = 'infeasible' | 'busy' | 'timeout' | 'limit' | 'error'
export type BuildMessages = Record<BuildFailReason, string>

export type BuildOutcome =
  | { ok: true; run: FlowRun; runsLeft?: number; setup?: TimetableSetup }
  | {
      ok: false
      reason: BuildFailReason
      message: string
      explanation?: Explanation
      /** Nothing fits only, when the backend found a week close to it. */
      closest?: Closest
      runsLeft?: number
      /** A 429: try again later. Never counts. */
      rateLimited?: true
      /**
       * The backend answered that this try didn't count: a refusal it named (busy, a timeout, an error,
       * the limit) or a 429. Never set when the call threw (a 5xx, a 504 from a proxy, a dropped
       * connection): the build may have run and counted.
       */
      notCounted?: true
      /** The free workspace's sign-in ended: ask for the email again. */
      expired?: true
      /** Inside SchoolMule, the school is read-only: a plain notice, and trying again won't help. */
      paused?: true
      /** The setup the backend tried (after a change in words, it saved its own). */
      setup?: TimetableSetup
    }

export type FlowStep = 'result' | 'nothingFits' | 'after' | 'save' | 'stay'

const REASONS: BuildFailReason[] = ['infeasible', 'busy', 'timeout', 'limit', 'error']
const TEMPLATES: TimetableSetup['template'][] = ['school', 'camp', 'event', 'league']
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const first = (o: Record<string, unknown>, ...keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null)

/** Takes off `{ status, data }` (the planner's routes) and one named wrapper such as `{ workspace }`. */
function unwrap(raw: unknown, key?: string): unknown {
  let v = raw
  if (isObject(v) && 'status' in v && 'data' in v) v = v.data
  if (key && isObject(v) && isObject(v[key])) v = v[key]
  return v
}

export function isSetup(v: unknown): v is TimetableSetup {
  return isObject(v) && ['days', 'groups', 'people', 'places', 'activities', 'rules'].every((k) => Array.isArray(v[k]))
}

function optionFrom(raw: unknown, i: number): FlowOption | null {
  if (!isObject(raw) || !Array.isArray(raw.sessions)) return null
  return {
    index: isNumber(raw.index) ? raw.index : i,
    scheduleId: str(raw.scheduleId),
    title: str(raw.title),
    sessions: raw.sessions as TimetableSession[],
    ...(raw.meta !== undefined ? { meta: raw.meta } : {}),
    ...(raw.metrics !== undefined ? { metrics: raw.metrics } : {}),
  }
}

function runFrom(raw: unknown): FlowRun | null {
  if (!isObject(raw) || !Array.isArray(raw.options)) return null
  const options = raw.options.map(optionFrom).filter((o): o is FlowOption => o !== null)
  return { id: str(raw.id), options }
}

function explanationFrom(raw: unknown): Explanation {
  const v = isObject(raw) ? raw : {}
  const causes = (Array.isArray(v.causes) ? v.causes : [])
    .filter((c): c is Record<string, unknown> => isObject(c) && typeof c.text === 'string' && c.text.trim() !== '')
    .map((c) => ({ text: c.text as string, ...(c.numbers !== undefined ? { numbers: c.numbers } : {}) }))
  const fixes = (Array.isArray(v.fixes) ? v.fixes : [])
    .filter((f): f is Record<string, unknown> =>
      isObject(f) && typeof f.id === 'string' && typeof f.title === 'string' && Array.isArray(f.patch))
    .map((f) => ({ id: f.id as string, title: f.title as string, detail: str(f.detail), patch: f.patch as SetupPatch }))
  return { causes, fixes }
}

const isWhole = (v: unknown, min: number): v is number => isNumber(v) && Number.isInteger(v) && v >= min

/** Enough of a lesson for the grid to draw it. */
const isSession = (v: unknown): v is TimetableSession =>
  isObject(v) && typeof v.courseId === 'string' && typeof v.classGroupId === 'string' && typeof v.teacherId === 'string'
  && isNumber(v.sessionIndex) && isNumber(v.day) && isNumber(v.startMin) && isNumber(v.endMin)

/** A lesson's own fields only. */
const sessionOf = (v: TimetableSession): TimetableSession => ({
  courseId: v.courseId,
  sessionIndex: v.sessionIndex,
  classGroupId: v.classGroupId,
  ...(typeof v.courseName === 'string' ? { courseName: v.courseName } : {}),
  day: v.day,
  startMin: v.startMin,
  endMin: v.endMin,
  teacherId: v.teacherId,
  ...(typeof v.roomId === 'string' || v.roomId === null ? { roomId: v.roomId } : {}),
})

function leftOutFrom(raw: unknown): LeftOut | null {
  if (!isObject(raw)) return null
  const activityId = first(raw, 'activityId', 'activity_id')
  const groupId = first(raw, 'groupId', 'group_id')
  const text = str(raw.text).trim()
  if (typeof activityId !== 'string' || typeof groupId !== 'string' || !text || !isWhole(raw.count, 1)) return null
  return { activityId, groupId, count: raw.count, text }
}

/**
 * A build's `closest`, or null when it is missing or anything in it is malformed: then Nothing fits
 * shows no link at all. Only the contract's fields are kept, so nothing (a scheduleId, an index)
 * could make it a saved timetable or a run.
 */
export function closestFrom(raw: unknown): Closest | null {
  if (!isObject(raw) || !Array.isArray(raw.sessions) || !Array.isArray(raw.unplaced)) return null
  const placedCount = first(raw, 'placedCount', 'placed_count')
  const unplacedCount = first(raw, 'unplacedCount', 'unplaced_count')
  if (!isWhole(placedCount, 1) || !isWhole(unplacedCount, 1) || typeof raw.best !== 'boolean') return null
  if (raw.sessions.length === 0 || !raw.sessions.every(isSession)) return null
  const unplaced = raw.unplaced.map(leftOutFrom)
  if (unplaced.length === 0 || unplaced.some((u) => u === null)) return null
  return { sessions: raw.sessions.map(sessionOf), unplaced: unplaced as LeftOut[], placedCount, unplacedCount, best: raw.best }
}

/** A build's reply as one of the outcomes the flow knows. Anything unreadable is an error that never counts. */
export function normalizeBuild(raw: unknown, messages: BuildMessages): BuildOutcome {
  const v = unwrap(raw)
  const error = (): BuildOutcome => ({ ok: false, reason: 'error', message: messages.error })
  if (!isObject(v)) return error()
  if (v.rateLimited === true) return { ok: false, reason: 'error', message: str(v.message) || messages.error, rateLimited: true, notCounted: true }
  if (v.workspaceExpired === true) return { ok: false, reason: 'error', message: str(v.message) || messages.error, expired: true }
  const runsLeft = isNumber(v.runsLeft) ? { runsLeft: v.runsLeft } : {}
  if (v.ok === true) {
    const run = runFrom(v.run)
    if (!run || run.options.length === 0) return error()
    return { ok: true, run, ...runsLeft, ...(isSetup(v.setup) ? { setup: v.setup } : {}) }
  }
  const named = REASONS.includes(v.reason as BuildFailReason)
  const reason = named ? (v.reason as BuildFailReason) : 'error'
  const message = str(v.message).trim() || messages[reason]
  const setup = isSetup(v.setup) ? { setup: v.setup } : {}
  if (reason === 'infeasible') {
    const closest = closestFrom(v.closest)
    return { ok: false, reason, message, explanation: explanationFrom(v.explanation), ...(closest ? { closest } : {}), ...runsLeft, ...setup }
  }
  // The backend's own refusal: it says what happened, and it didn't count.
  const answered = v.ok === false && named ? { notCounted: true as const } : {}
  return { ok: false, reason, message, ...runsLeft, ...setup, ...answered }
}

/**
 * Whether Try again may add "This try didn't count.": on the free page only, and only when the
 * backend said so. After a call that threw, the build may have run and counted.
 */
export function saysNotCounted(outcome: BuildOutcome, mode: 'public' | 'app'): boolean {
  return mode === 'public' && !outcome.ok && outcome.notCounted === true
}

/** The closest timetable Nothing fits may show: the free page's only. Inside SchoolMule there is none. */
export function closestFor(outcome: BuildOutcome, mode: 'public' | 'app'): Closest | null {
  if (mode === 'app' || outcome.ok || outcome.reason !== 'infeasible') return null
  return outcome.closest ?? null
}

/** What Nothing fits shows, kept by the page until the next build that fits or fails anew. */
export interface NothingFitsFailure {
  explanation?: Explanation
  message: string
  /** The change in words that led here, if it was one. */
  instruction?: string
  /** The change was taken into the setup, so Undo my change can put it back. */
  undoable: boolean
  /** The setup this was explained against: every fix is applied to it, so none is applied twice or stacked. */
  base: TimetableSetup | null
  /** Free page only: the closest week, to look at. It stays here and never goes into the store as a run. */
  closest: Closest | null
  /** One more for each Nothing fits, so what it shows (the closest week open, its view and pick) starts fresh. */
  seq: number
}

/**
 * What a build leaves for Nothing fits: a new failure (with its own closest week, or none) when
 * nothing fits, nothing after a timetable that worked, and the same failure after busy, a timeout,
 * an error or the limit, which keep the person where they are.
 */
export function failureAfterBuild(
  previous: NothingFitsFailure | null,
  outcome: BuildOutcome,
  { mode, instruction, undoable, base }: { mode: 'public' | 'app'; instruction?: string; undoable: boolean; base: TimetableSetup | null },
): NothingFitsFailure | null {
  if (outcome.ok) return null
  if (outcome.reason !== 'infeasible') return previous
  return {
    explanation: outcome.explanation,
    message: outcome.message,
    ...(instruction ? { instruction } : {}),
    undoable,
    base,
    closest: closestFor(outcome, mode),
    seq: (previous?.seq ?? 0) + 1,
  }
}

/** The run a build adds to the store: only a timetable that worked. A closest week never is one. */
export function runToKeep(outcome: BuildOutcome): FlowRun | null {
  return outcome.ok ? outcome.run : null
}

/**
 * Where a build takes the person. Busy, timeout and errors stay on the same screen with the
 * message and Try again. Inside SchoolMule there is no Save and no After 3.
 */
export function stepAfterBuild(outcome: BuildOutcome, mode: 'public' | 'app'): FlowStep {
  if (outcome.ok) return 'result'
  if (outcome.reason === 'infeasible') return 'nothingFits'
  if (mode === 'app') return 'stay'
  if (outcome.reason === 'limit') return 'after'
  if (outcome.expired) return 'save'
  return 'stay'
}

/** Free timetables left, from `runsLeft` or `runsUsed` (either spelling); undefined when not said. */
export function runsLeftOf(raw: unknown): number | undefined {
  const v = unwrap(raw, 'workspace')
  if (!isObject(v)) return undefined
  const left = first(v, 'runsLeft', 'runs_left')
  if (isNumber(left)) return Math.max(0, Math.min(FREE_RUNS, left))
  const used = first(v, 'runsUsed', 'runs_used')
  if (isNumber(used)) return Math.max(0, FREE_RUNS - used)
  return undefined
}

export interface WorkspaceInfo {
  schoolName?: string
  runsLeft?: number
  setup: TimetableSetup | null
}

export function workspaceInfo(raw: unknown): WorkspaceInfo | null {
  const v = unwrap(raw, 'workspace')
  if (!isObject(v)) return null
  const schoolName = str(first(v, 'schoolName', 'school_name'))
  const runsLeft = runsLeftOf(v)
  return {
    ...(schoolName ? { schoolName } : {}),
    ...(runsLeft !== undefined ? { runsLeft } : {}),
    setup: isSetup(v.setup) ? v.setup : null,
  }
}

export interface SavedSchedule {
  id: string
  title: string
  createdAt: string | null
}

/** GET /workspace/schedules: the timetables a workspace has made. */
export function schedulesFrom(raw: unknown): SavedSchedule[] {
  let v = unwrap(raw, 'schedules')
  if (isObject(v) && Array.isArray(v.schedules)) v = v.schedules
  else if (isObject(v) && Array.isArray(v.data)) v = v.data
  if (!Array.isArray(v)) return []
  return v
    .filter((s): s is Record<string, unknown> => isObject(s) && typeof s.id === 'string')
    .map((s) => ({
      id: s.id as string,
      title: str(s.title),
      createdAt: str(first(s, 'createdAt', 'created_at', 'runDate', 'run_date')) || null,
    }))
}

export interface SavedTimetable {
  id: string
  title: string
  sessions: TimetableSession[]
  runId: string | null
  optionIndex: number
  setup: TimetableSetup | null
}

/** GET /workspace/schedules/:id: one timetable, with the run it came from when the backend says. */
export function scheduleFrom(raw: unknown): SavedTimetable | null {
  const v = unwrap(raw, 'schedule')
  if (!isObject(v) || typeof v.id !== 'string' || !Array.isArray(v.sessions)) return null
  const optionIndex = first(v, 'optionIndex', 'option_index')
  return {
    id: v.id,
    title: str(v.title),
    sessions: v.sessions as TimetableSession[],
    runId: str(first(v, 'runId', 'run_id')) || null,
    optionIndex: isNumber(optionIndex) ? optionIndex : 0,
    setup: isSetup(v.setup) ? v.setup : null,
  }
}

type Named = { id: string; name: string }

/** A list of names sent as [{ id, name }] or as { id: name }. Other fields on an item are kept. */
function namedList(raw: unknown): (Named & Record<string, unknown>)[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((n): n is Record<string, unknown> => isObject(n) && typeof n.id === 'string')
      .map((n) => ({ ...n, id: n.id as string, name: str(n.name) }))
  }
  if (isObject(raw)) return Object.entries(raw).map(([id, name]) => ({ id, name: str(name) }))
  return []
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const spans = (v: unknown) =>
  (Array.isArray(v) ? v : []).filter((r): r is { startMin: number; endMin: number } => isObject(r) && isNumber(r.startMin) && isNumber(r.endMin))

function dayFrom(raw: unknown, template: TimetableSetup['template']): SetupDay | null {
  const v = isNumber(raw) ? { iso: raw } : raw
  if (!isObject(v)) return null
  const iso = first(v, 'iso', 'day', 'dayOfWeek')
  if (!isNumber(iso)) return null
  const fallback = template === 'school' ? (WEEKDAYS[iso - 1] ?? `Day ${iso}`) : `Day ${iso}`
  const breaks = (Array.isArray(v.breaks) ? v.breaks : [])
    .filter((b): b is Record<string, unknown> => isObject(b) && isNumber(b.startMin) && isNumber(b.endMin))
    .map((b, i) => ({
      id: str(b.id) || `b${i}`,
      label: str(b.label),
      startMin: b.startMin as number,
      endMin: b.endMin as number,
      ...(strings(b.groupIds).length ? { groupIds: strings(b.groupIds) } : {}),
    }))
  return { id: str(v.id) || String(iso), label: str(v.label) || fallback, iso, ranges: spans(v.ranges), breaks }
}

export interface SharedTimetable {
  title: string
  schoolName: string | null
  /** Only names and days: enough to draw the grid, nothing to build from. */
  setup: TimetableSetup
  sessions: TimetableSession[]
}

/** GET /share/:token: `{ title, setupNames, sessions, days }`, read into a setup the grid can draw. */
export function sharedFrom(raw: unknown): SharedTimetable | null {
  const v = unwrap(raw)
  if (!isObject(v) || !Array.isArray(v.sessions)) return null
  const sessions = v.sessions as TimetableSession[]
  const template = TEMPLATES.find((t) => t === v.template) ?? 'school'
  const names = isObject(v.setupNames) ? v.setupNames : isObject(v.names) ? v.names : {}
  const plain = (list: Named[]) => list.map(({ id, name }) => ({ id, name }))
  const sentDays = (Array.isArray(v.days) ? v.days : []).map((d) => dayFrom(d, template)).filter((d): d is SetupDay => d !== null)
  const days = sentDays.length
    ? sentDays
    : [...new Set(sessions.map((s) => s.day))].sort((a, b) => a - b).map((iso) => dayFrom({ iso }, template) as SetupDay)
  return {
    title: str(v.title),
    schoolName: str(first(v, 'schoolName', 'school_name')) || null,
    setup: {
      version: 1,
      template,
      defaultMinutes: 40,
      days,
      groups: plain(namedList(names.groups)),
      people: plain(namedList(names.people)),
      places: plain(namedList(names.places)),
      activities: namedList(names.activities).map((a) => ({
        id: a.id,
        name: a.name,
        groupIds: strings(a.groupIds),
        peopleIds: [],
        perWeek: 0,
        ...(typeof a.placeId === 'string' ? { placeId: a.placeId } : {}),
      })),
      rules: [],
    },
    sessions,
  }
}

/**
 * "Use this fix": the fix's patch on the setup Nothing fits was explained against, never on what the
 * store holds now. Pressing it again (after a busy build) or another fix starts from the same base,
 * so a fix is never applied twice or stacked on another. Null when the patch no longer fits.
 */
export function fixedSetup(base: TimetableSetup, fix: Fix): TimetableSetup | null {
  try {
    return applyPatch(base, fix.patch)
  } catch (err) {
    if (err instanceof PatchError) return null
    throw err
  }
}

export const SCHEDULE_TITLE_MAX = 80

/** A new name for a saved timetable: trimmed, 1 to 80 characters. */
export function scheduleTitle(input: string): { ok: true; title: string } | { ok: false; problem: 'empty' | 'long' } {
  const title = input.trim()
  if (!title) return { ok: false, problem: 'empty' }
  if (title.length > SCHEDULE_TITLE_MAX) return { ok: false, problem: 'long' }
  return { ok: true, title }
}

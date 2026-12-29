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

export type BuildFailReason = 'infeasible' | 'busy' | 'timeout' | 'limit' | 'error'
export type BuildMessages = Record<BuildFailReason, string>

export type BuildOutcome =
  | { ok: true; run: FlowRun; runsLeft?: number; setup?: TimetableSetup }
  | {
      ok: false
      reason: BuildFailReason
      message: string
      explanation?: Explanation
      runsLeft?: number
      /** A 429: try again later. Never counts. */
      rateLimited?: true
      /** The free workspace's sign-in ended: ask for the email again. */
      expired?: true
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

/** A build's reply as one of the outcomes the flow knows. Anything unreadable is an error that never counts. */
export function normalizeBuild(raw: unknown, messages: BuildMessages): BuildOutcome {
  const v = unwrap(raw)
  const error = (): BuildOutcome => ({ ok: false, reason: 'error', message: messages.error })
  if (!isObject(v)) return error()
  if (v.rateLimited === true) return { ok: false, reason: 'error', message: str(v.message) || messages.error, rateLimited: true }
  if (v.workspaceExpired === true) return { ok: false, reason: 'error', message: str(v.message) || messages.error, expired: true }
  const runsLeft = isNumber(v.runsLeft) ? { runsLeft: v.runsLeft } : {}
  if (v.ok === true) {
    const run = runFrom(v.run)
    if (!run || run.options.length === 0) return error()
    return { ok: true, run, ...runsLeft, ...(isSetup(v.setup) ? { setup: v.setup } : {}) }
  }
  const reason = REASONS.includes(v.reason as BuildFailReason) ? (v.reason as BuildFailReason) : 'error'
  const message = str(v.message).trim() || messages[reason]
  const setup = isSetup(v.setup) ? { setup: v.setup } : {}
  if (reason === 'infeasible') return { ok: false, reason, message, explanation: explanationFrom(v.explanation), ...runsLeft, ...setup }
  return { ok: false, reason, message, ...runsLeft, ...setup }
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

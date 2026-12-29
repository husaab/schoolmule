// Rules on the Check screen: the plain sentence on each card, where it came from, Must and Prefer,
// and the editor's defaults and checks. Pure: the app copies this file.

import type { SetupDay, SetupRule, TimetableSetup } from './types'
import { listText, plural } from './text'
import { timeSpan } from './time'

export type RuleKind = SetupRule['kind']
export type TargetKey = keyof SetupRule['target']
export type RuleSource = SetupRule['source']

export const RULE_KINDS: RuleKind[] = ['window', 'availability', 'spread', 'consecutive', 'load', 'same_time', 'order', 'avoid_after']

const LESSON_TARGETS: TargetKey[] = ['activityIds', 'groupIds', 'peopleIds', 'placeIds']
const ALL_TARGETS: TargetKey[] = LESSON_TARGETS

/** The target lists the editor offers for each kind (shared context: rule params, by kind). A lesson
 * rule can be narrowed to some people or places too: the solver takes those as teacherIds and roomIds. */
export const RULE_TARGETS: Record<RuleKind, TargetKey[]> = {
  window: LESSON_TARGETS,
  availability: ['peopleIds', 'groupIds', 'placeIds'],
  spread: LESSON_TARGETS,
  consecutive: ['peopleIds', 'groupIds', 'placeIds'],
  load: ['peopleIds', 'groupIds'],
  same_time: LESSON_TARGETS,
  order: LESSON_TARGETS,
  avoid_after: LESSON_TARGETS,
}

/** The target lists the editor shows for a rule: its kind's, then any other list the rule already has,
 * so nothing a rule is narrowed to is ever hidden or dropped. */
export function ruleTargetKeys(rule: SetupRule): TargetKey[] {
  const keys = [...RULE_TARGETS[rule.kind]]
  for (const key of ALL_TARGETS) if (!keys.includes(key) && rule.target[key]?.length) keys.push(key)
  return keys
}

/** Kinds whose rule is about lessons; the others are about people, groups or places. */
const ABOUT_LESSONS = new Set<RuleKind>(['window', 'spread', 'same_time', 'order', 'avoid_after'])

export interface RuleWindow {
  dayId?: string
  startMin: number
  endMin: number
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const windowsOf = (params: Record<string, unknown>): RuleWindow[] =>
  Array.isArray(params.windows) ? (params.windows as RuleWindow[]).filter((w) => w && typeof w === 'object') : []

function namesOf(wanted: string[] | undefined, list: { id: string; name: string }[]): string[] {
  const out: string[] = []
  for (const id of wanted ?? []) {
    const name = list.find((x) => x.id === id)?.name
    if (name && !out.includes(name)) out.push(name)
  }
  return out
}

/** Who or what the rule is about, from the setup's own names. */
function subject(rule: SetupRule, setup: TimetableSetup): string {
  const t = rule.target
  const lessons = namesOf(t.activityIds, setup.activities)
  const groups = namesOf(t.groupIds, setup.groups)
  const people = namesOf(t.peopleIds, setup.people)
  const places = namesOf(t.placeIds, setup.places)
  if (ABOUT_LESSONS.has(rule.kind) && (people.length || places.length)) {
    // "PE for Grade 4 with Other Teacher in Gym", "Lessons in Gym"
    let text = lessons.length ? listText(lessons) : 'Lessons'
    if (groups.length) text += ` for ${listText(groups)}`
    if (people.length) text += ` with ${listText(people)}`
    if (places.length) text += ` in ${listText(places)}`
    return text
  }
  const parts: string[] = []
  if (lessons.length) parts.push(groups.length ? `${listText(lessons)} for ${listText(groups)}` : listText(lessons))
  parts.push(...people)
  if (!lessons.length) parts.push(...groups)
  parts.push(...places)
  if (parts.length) return listText(parts)
  return ABOUT_LESSONS.has(rule.kind) ? 'Every lesson' : 'Everyone'
}

const dayStart = (day: SetupDay) => Math.min(...day.ranges.map((r) => r.startMin))
const dayEnd = (day: SetupDay) => Math.max(...day.ranges.map((r) => r.endMin))

function windowText(w: RuleWindow, setup: TimetableSetup): string {
  const span = `from ${timeSpan(w.startMin, w.endMin)}`
  const day = w.dayId ? setup.days.find((d) => d.id === w.dayId) : undefined
  if (!day) return span
  if (day.ranges.length && w.startMin <= dayStart(day) && w.endMin >= dayEnd(day)) return `on ${day.label}`
  return `on ${day.label} ${span}`
}

function windowsText(params: Record<string, unknown>, setup: TimetableSetup): string {
  const windows = windowsOf(params)
  return windows.length ? windows.map((w) => windowText(w, setup)).join(' or ') : 'at times still to pick'
}

function breakLabel(setup: TimetableSetup, breakId: unknown): string | undefined {
  for (const day of setup.days) {
    const found = day.breaks.find((b) => b.id === breakId)
    if (found) return found.label
  }
  return undefined
}

function predicate(rule: SetupRule, setup: TimetableSetup): string {
  const p = rule.params
  switch (rule.kind) {
    case 'window':
      return `${p.mode === 'never' ? 'never' : 'only'} ${windowsText(p, setup)}`
    case 'availability':
      return `${p.mode === 'never' ? 'not available' : 'only available'} ${windowsText(p, setup)}`
    case 'spread': {
      const parts: string[] = []
      const perDay = num(p.maxPerDay)
      const repeats = num(p.maxDaysWithRepeats)
      if (perDay !== undefined) parts.push(`at most ${perDay} a day`)
      if (repeats !== undefined) parts.push(`more than 1 a day on at most ${plural(repeats, 'day', 'days')}`)
      if (p.notConsecutiveDays === true) parts.push('not on days in a row')
      return parts.length ? parts.join(', ') : 'spread over the week'
    }
    case 'consecutive': {
      const gap = num(p.breakMinutes)
      const base = `no more than ${num(p.maxInRow) ?? 'a few'} in a row`
      return gap !== undefined && gap !== 10 ? `${base}, a ${gap}-minute gap starts a new run` : base
    }
    case 'load': {
      const parts: string[] = []
      const perDay = num(p.maxPerDay)
      const perWeek = num(p.maxPerWeek)
      const days = num(p.maxDaysPerWeek)
      const spares = num(p.maxSparesPerDay)
      if (perDay !== undefined) parts.push(`at most ${perDay} a day`)
      if (perWeek !== undefined) parts.push(`at most ${perWeek} a week`)
      if (days !== undefined) parts.push(`on at most ${plural(days, 'day', 'days')} a week`)
      if (spares !== undefined) parts.push(spares === 0 ? 'no spares in the day' : `at most ${plural(spares, 'spare', 'spares')} a day`)
      return parts.length ? parts.join(', ') : 'a limit still to set'
    }
    case 'same_time':
      return 'at the same time each day'
    case 'order': {
      const before = namesOf(ids(p.beforeActivityIds), setup.activities)
      return `after ${before.length ? listText(before) : 'another lesson'} on the same day`
    }
    case 'avoid_after':
      return `not right after ${breakLabel(setup, p.breakId) ?? 'a break'}`
  }
}

/** The card's plain sentence, built from the setup's names: "Mr. Patel: not available on Wednesday". */
export function ruleSentence(rule: SetupRule, setup: TimetableSetup): string {
  return `${subject(rule, setup)}: ${predicate(rule, setup)}`
}

/** What a rule card says: the rule's own text when it has one, else the sentence. */
export const ruleCardText = (rule: SetupRule, setup: TimetableSetup) => rule.text?.trim() || ruleSentence(rule, setup)

/** The line under a rule: where it came from. */
export function sourceLine(source: RuleSource): string {
  if ('assumed' in source) return `Assumed: ${source.assumed}`
  const quote = source.quote?.trim()
  if (source.file) {
    const where = source.page != null ? `From: ${source.file}, page ${source.page}` : `From: ${source.file}`
    return quote ? `${where}: "${quote}"` : where
  }
  return quote ? `From your text: "${quote}"` : 'Added by you'
}

export const isAssumed = (rule: SetupRule) => 'assumed' in rule.source

/** A spares limit compiles into the teacher's own field, which is always enforced: it is Must and stays Must. */
export const isAlwaysKept = (rule: SetupRule) => rule.kind === 'load' && num(rule.params.maxSparesPerDay) !== undefined

/** Must becomes Prefer and back. A rule that is always kept stays Must. */
export function toggleStrength(rule: SetupRule): SetupRule {
  if (isAlwaysKept(rule)) return { ...rule, strength: 'must' }
  return { ...rule, strength: rule.strength === 'must' ? 'prefer' : 'must' }
}

function defaultParams(kind: RuleKind, setup: TimetableSetup): Record<string, unknown> {
  const day = setup.days.find((d) => d.ranges.length)
  const breaks = setup.days.flatMap((d) => d.breaks)
  switch (kind) {
    case 'window': {
      if (!day) return { mode: 'only', windows: [] }
      const start = dayStart(day)
      const firstBreak = day.breaks.filter((b) => b.startMin > start).sort((a, b) => a.startMin - b.startMin)[0]
      return { mode: 'only', windows: [{ startMin: start, endMin: firstBreak?.startMin ?? Math.min(dayEnd(day), start + 180) }] }
    }
    case 'availability':
      return day ? { mode: 'never', windows: [{ dayId: day.id, startMin: dayStart(day), endMin: dayEnd(day) }] } : { mode: 'never', windows: [] }
    case 'spread':
      return { maxPerDay: 1 }
    case 'consecutive':
      return { maxInRow: 3 }
    case 'load':
      return { maxPerDay: 5 }
    case 'same_time':
      return {}
    case 'order':
      return { beforeActivityIds: [] }
    case 'avoid_after':
      return { breakId: breaks[0]?.id ?? '' }
  }
}

/** A new rule typed by hand: Must, about everyone, with params that make sense for this setup. */
export function newRule(kind: RuleKind, setup: TimetableSetup, id: string): SetupRule {
  return { id, kind, strength: 'must', target: {}, params: defaultParams(kind, setup), source: { quote: '' }, text: '' }
}

/** Every target list that names something, copied. Empty lists go: they would mean "everyone" anyway. */
function keptTargets(rule: SetupRule): SetupRule['target'] {
  const target: SetupRule['target'] = {}
  for (const key of ALL_TARGETS) if (rule.target[key]?.length) target[key] = [...(rule.target[key] ?? [])]
  return target
}

/** The editor switched kind: keep the rule, its strength, source and every target (the editor shows them all). */
export function withKind(rule: SetupRule, kind: RuleKind, setup: TimetableSetup): SetupRule {
  return { ...rule, kind, target: keptTargets(rule), params: defaultParams(kind, setup), text: '' }
}

/** A rule as the editor saves it: no target it had is dropped, a spares limit stays Must, and the card's
 * sentence is written from the setup's names. */
export function finishRule(rule: SetupRule, setup: TimetableSetup): SetupRule {
  const out: SetupRule = { ...rule, target: keptTargets(rule), strength: isAlwaysKept(rule) ? 'must' : rule.strength }
  return { ...out, text: ruleSentence(out, setup) }
}

export type RuleProblem =
  | 'needsActivity' | 'needsBefore' | 'needsBreak' | 'needsWindow' | 'badWindow' | 'needsLimit' | 'badNumber' | 'badGap' | 'badLimit'

const badCount = (v: unknown, min: number, max = Infinity) =>
  v !== undefined && !(Number.isInteger(v) && (v as number) >= min && (v as number) <= max)

/** The load limits, as the scheduler takes them: [key, least, most]. 0 spares a day means no gaps. */
const LOAD_LIMITS: [string, number, number][] = [
  ['maxPerDay', 1, Infinity], ['maxPerWeek', 1, Infinity], ['maxDaysPerWeek', 1, 7], ['maxSparesPerDay', 0, Infinity],
]

/** What stops a rule from being saved, or null. */
export function ruleProblem(rule: SetupRule, setup: TimetableSetup): RuleProblem | null {
  const p = rule.params
  const known = (list: string[] | undefined) => (list ?? []).filter((id) => setup.activities.some((a) => a.id === id))
  switch (rule.kind) {
    case 'window':
    case 'availability': {
      const windows = windowsOf(p)
      if (!windows.length) return 'needsWindow'
      if (windows.some((w) => num(w.startMin) === undefined || num(w.endMin) === undefined || w.endMin <= w.startMin)) return 'badWindow'
      return null
    }
    case 'spread': {
      if (p.maxPerDay === undefined && p.maxDaysWithRepeats === undefined && p.notConsecutiveDays !== true) return 'needsLimit'
      return badCount(p.maxPerDay, 1) || badCount(p.maxDaysWithRepeats, 0) ? 'badNumber' : null
    }
    case 'consecutive':
      if (badCount(p.maxInRow ?? 0, 1)) return 'badNumber'
      // A gap of 0 would never end a run; the scheduler refuses it.
      return badCount(p.breakMinutes, 1) ? 'badGap' : null
    case 'load': {
      if (LOAD_LIMITS.every(([k]) => p[k] === undefined)) return 'needsLimit'
      return LOAD_LIMITS.some(([k, min, max]) => badCount(p[k], min, max)) ? 'badLimit' : null
    }
    case 'same_time':
      return known(rule.target.activityIds).length ? null : 'needsActivity'
    case 'order':
      if (!known(rule.target.activityIds).length) return 'needsActivity'
      return known(ids(p.beforeActivityIds)).length ? null : 'needsBefore'
    case 'avoid_after':
      return breakLabel(setup, p.breakId) === undefined ? 'needsBreak' : null
  }
}

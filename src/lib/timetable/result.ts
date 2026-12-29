// The timetable screen's side facts: the rules check, the line under each option, and the lessons
// moved by hand that "Lock what I moved, redo the rest" pins. Pure: the app copies this file.

import { ruleCardText } from './rules'
import { sessionKey } from './sessions'
import type { TimetableSession, TimetableSetup } from './types'

export interface Preferences {
  kept: number
  total: number
  /** `text`: the rule's own words, when the backend sends them. */
  missed: { ruleId: string; text?: string; count: number }[]
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** The solver's `metrics.preferences`, or null when an option has none (or something else). */
export function preferencesOf(metrics: unknown): Preferences | null {
  const p = isObject(metrics) ? metrics.preferences : undefined
  if (!isObject(p) || !isNumber(p.kept) || !isNumber(p.total)) return null
  const missed = Array.isArray(p.missed)
    ? p.missed.filter((m): m is { ruleId: string; text?: unknown; count: number } => isObject(m) && typeof m.ruleId === 'string' && isNumber(m.count))
      .map((m) => ({ ruleId: m.ruleId, ...(typeof m.text === 'string' && m.text.trim() ? { text: m.text } : {}), count: m.count }))
    : []
  return { kept: p.kept, total: p.total, missed }
}

export interface RuleCheck {
  id: string
  text: string
  /** must: always kept (the solver never breaks one); kept or missed: a Prefer, by the metrics; prefer: no metrics to say. */
  status: 'must' | 'kept' | 'missed' | 'prefer'
  missed: number
}

const ORDER: Record<RuleCheck['status'], number> = { must: 0, missed: 1, kept: 2, prefer: 2 }

/** Every rule as built: Musts first, then the Prefers missed, then the Prefers kept. */
export function rulesCheck(setup: TimetableSetup, metrics: unknown): RuleCheck[] {
  const prefs = preferencesOf(metrics)
  const missedBy = new Map((prefs?.missed ?? []).map((m) => [m.ruleId, m.count]))
  const out = setup.rules.map((rule): RuleCheck => {
    const text = ruleCardText(rule, setup)
    if (rule.strength === 'must') return { id: rule.id, text, status: 'must', missed: 0 }
    if (!prefs) return { id: rule.id, text, status: 'prefer', missed: 0 }
    const missed = missedBy.get(rule.id) ?? 0
    return { id: rule.id, text, status: missed > 0 ? 'missed' : 'kept', missed }
  })
  return out.map((c, i) => ({ c, i })).sort((a, b) => ORDER[a.c.status] - ORDER[b.c.status] || a.i - b.i).map(({ c }) => c)
}

/** The one line of metrics under an option's title. */
export function optionMeta(option: { meta?: unknown }): string {
  if (typeof option.meta === 'string') return option.meta
  if (isObject(option.meta) && typeof option.meta.text === 'string') return option.meta.text
  return ''
}

export interface Pin {
  courseId: string
  sessionIndex: number
  day: number
  startMin: number
  teacherId: string
  roomId: string | null
}

/** Lessons now somewhere else than the option placed them: these stay put when the rest is redone. */
export function movedPins(original: TimetableSession[], current: TimetableSession[]): Pin[] {
  const before = new Map(original.map((s) => [sessionKey(s), s]))
  const pins: Pin[] = []
  for (const s of current) {
    const was = before.get(sessionKey(s))
    if (!was || (was.day === s.day && was.startMin === s.startMin)) continue
    pins.push({ courseId: s.courseId, sessionIndex: s.sessionIndex, day: s.day, startMin: s.startMin, teacherId: s.teacherId, roomId: s.roomId ?? null })
  }
  return pins
}

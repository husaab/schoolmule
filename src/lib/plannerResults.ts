// What the Schedule Planner says about generated options: each option's heading, how many Prefer
// rules it keeps and which it missed, and handing the describe page's options to the schedule
// page. Pure: the app copies this file.

import type { CandidatePreferences, ScheduleCandidate, ScheduleSession } from '@/services/types/schedulePlanner'
import { isSetup, type FlowOption } from './timetable/flow'
import { PatchError, applyPatch, rebasePatch } from './timetable/patch'
import { preferencesOf } from './timetable/result'
import { plural } from './timetable/text'
import type { SetupDay, SetupPatch, TimetableSession, TimetableSetup } from './timetable/types'

/** "Option 2 of 3: Fewest gaps"; without a count "Option 2: Fewest gaps"; "Option 2" when it has no title. */
export function optionHeading(index: number, title?: string | null, total?: number): string {
  const t = title?.trim()
  const n = total && total > 0 ? `Option ${index + 1} of ${total}` : `Option ${index + 1}`
  return t ? `${n}: ${t}` : n
}

/** "8 of 9 preferences kept", or null when there is nothing to say. */
export function preferencesLine(prefs: CandidatePreferences | null | undefined): string | null {
  const p = preferencesOf({ preferences: prefs })
  if (!p || p.total <= 0) return null
  return `${p.kept} of ${plural(p.total, 'preference', 'preferences')} kept`
}

/** Each missed preference in its own words (or the sentence `textFor` gives), with how often. */
export function missedLines(prefs: CandidatePreferences | null | undefined, textFor?: (ruleId: string) => string | undefined): string[] {
  const p = preferencesOf({ preferences: prefs })
  if (!p) return []
  return p.missed.map((m) => {
    const text = m.text?.trim() || textFor?.(m.ruleId)?.trim() || 'One of your preferences'
    return m.count > 1 ? `${text} (missed ${m.count} times)` : text
  })
}

/** A generator session with what the planner's own session needs filled in. */
export const toScheduleSession = (s: TimetableSession): ScheduleSession => ({
  ...s,
  courseName: s.courseName ?? '',
  roomId: s.roomId ?? null,
  pinned: !!s.pinned,
})

/** The run's options as planner candidates; the one being opened carries its hand moves. */
export function candidatesFromOptions(options: FlowOption[], openedIndex: number, openedSessions: TimetableSession[]): ScheduleCandidate[] {
  return options.map((o) => {
    const metrics = o.metrics as ScheduleCandidate['metrics'] | undefined
    return {
      candidateIndex: o.index,
      ...(o.title ? { title: o.title } : {}),
      sessions: (o.index === openedIndex ? openedSessions : o.sessions).map(toScheduleSession),
      ...(metrics ? { metrics } : {}),
    }
  })
}

const hoursOf = (days: SetupDay[]) =>
  JSON.stringify(
    days
      .filter((d) => d.ranges.length > 0)
      .map((d) => [d.iso ?? d.id, d.ranges.map((r) => [r.startMin, r.endMin])])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  )

/**
 * The planner already has something in it, so the describe page starts on Check and asks before
 * replacing. Anything in a list counts, and so do any break and any school hours that differ from a
 * blank planner's: no hours at all, or `blank` (what GET /setup answers for an empty planner).
 */
export function setupHasData(setup: TimetableSetup | null | undefined, blank?: TimetableSetup | null): boolean {
  if (!setup) return false
  if ([setup.groups, setup.people, setup.places, setup.activities, setup.rules].some((list) => Array.isArray(list) && list.length > 0)) return true
  const days = Array.isArray(setup.days) ? setup.days : []
  if (days.some((d) => Array.isArray(d.breaks) && d.breaks.length > 0)) return true
  const hours = hoursOf(days)
  return hours !== hoursOf([]) && (!blank || hours !== hoursOf(blank.days))
}

/**
 * "Use this fix" on the schedule page: the planner's setup with the fix in it, or null when it no
 * longer fits. The fix was worked out against `base` (the setup the explanation was about); it is
 * moved onto `current` (GET /setup now) first. An older backend sends no base: then it is applied to
 * `current` as it is.
 */
export function planFix(patch: SetupPatch, base: unknown, current: TimetableSetup): TimetableSetup | null {
  try {
    const moved = isSetup(base) ? rebasePatch(patch, base, current) : patch
    return moved ? applyPatch(current, moved) : null
  } catch (err) {
    if (err instanceof PatchError) return null
    throw err
  }
}

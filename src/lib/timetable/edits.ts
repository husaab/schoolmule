// Hand edits on the Check screen. Each edit is a pure function from one setup to the next; the screen
// turns the difference into a SetupPatch (patchFrom) so every change goes through applyPatch and Undo.
// Deleting something also tidies whatever pointed at it, so the setup stays valid. Pure: the app copies this file.

import type { SetupDay, SetupPatch, SetupRule, TimetableSetup } from './types'
import type { TargetKey } from './rules'

// ─── Which card a change belongs to ───────────────────────────────────────

export type CardId = 'week' | 'people' | 'lessons' | 'rules'

const CARD_ORDER: CardId[] = ['week', 'people', 'lessons', 'rules']
const CARD_OF: Record<string, CardId> = {
  days: 'week', defaultMinutes: 'week',
  groups: 'people', people: 'people', places: 'people',
  activities: 'lessons', pairings: 'lessons',
  rules: 'rules',
}

/** The cards a patch changed, in the order they sit on the page. */
export function cardsTouched(patch: SetupPatch): CardId[] {
  const hit = new Set<CardId>()
  for (const step of patch) {
    const card = CARD_OF[step.path.split('/')[1] ?? '']
    if (card) hit.add(card)
  }
  return CARD_ORDER.filter((c) => hit.has(c))
}

// ─── From one setup to the next, as a patch ───────────────────────────────

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Replaces each top-level part that differs; adds or removes optional parts. */
export function patchFrom(prev: TimetableSetup, next: TimetableSetup): SetupPatch {
  const a = prev as unknown as Record<string, unknown>
  const b = next as unknown as Record<string, unknown>
  const out: SetupPatch = []
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[key], b[key])) continue
    if (b[key] === undefined) out.push({ op: 'remove', path: `/${key}` })
    else if (a[key] === undefined) out.push({ op: 'add', path: `/${key}`, value: b[key] })
    else out.push({ op: 'replace', path: `/${key}`, value: b[key] })
  }
  return out
}

// ─── Ids for things added by hand ─────────────────────────────────────────

/** "Mr. O'Neil" -> "mr-o-neil", then "mr-o-neil-2" when that is taken. */
export function slugId(name: string, taken: Set<string>, fallback = 'item'): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || fallback
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

/** Every id in the setup, so a new one never clashes with any of them. */
export function takenIds(setup: TimetableSetup): Set<string> {
  return new Set([
    ...setup.days.map((d) => d.id),
    ...setup.days.flatMap((d) => d.breaks.map((b) => b.id)),
    ...setup.groups.map((g) => g.id),
    ...setup.people.map((p) => p.id),
    ...setup.places.map((p) => p.id),
    ...setup.activities.map((a) => a.id),
    ...setup.rules.map((r) => r.id),
  ])
}

// ─── Adding and changing ──────────────────────────────────────────────────

type ListKey = 'groups' | 'people' | 'places' | 'activities' | 'rules'

/** Replaces the item with the same id, or adds it to the end. */
export function upsert<K extends ListKey>(setup: TimetableSetup, key: K, item: TimetableSetup[K][number]): TimetableSetup {
  const list = setup[key] as { id: string }[]
  const at = list.findIndex((x) => x.id === item.id)
  const next = at < 0 ? [...list, item] : list.map((x, i) => (i === at ? item : x))
  return { ...setup, [key]: next }
}

// ─── Deleting, and tidying what pointed at it ─────────────────────────────

const idsIn = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/**
 * Takes the gone ids out of each rule's targets. A rule whose list for that kind becomes empty was only
 * about what is gone, so it goes too: keeping it would quietly widen it to everyone.
 */
function stripTargets(rules: SetupRule[], key: TargetKey, gone: Set<string>): SetupRule[] {
  if (!gone.size) return rules
  const out: SetupRule[] = []
  for (const rule of rules) {
    let next = rule
    const list = rule.target[key]
    if (list?.some((id) => gone.has(id))) {
      const left = list.filter((id) => !gone.has(id))
      if (!left.length) continue
      next = { ...next, target: { ...next.target, [key]: left } }
    }
    if (key === 'activityIds' && rule.kind === 'order') {
      const before = idsIn(rule.params.beforeActivityIds)
      if (before.some((id) => gone.has(id))) {
        const left = before.filter((id) => !gone.has(id))
        if (!left.length) continue
        next = { ...next, params: { ...next.params, beforeActivityIds: left } }
      }
    }
    out.push(next)
  }
  return out
}

export function removeRule(setup: TimetableSetup, id: string): TimetableSetup {
  return { ...setup, rules: setup.rules.filter((r) => r.id !== id) }
}

export function removeActivity(setup: TimetableSetup, id: string): TimetableSetup {
  return {
    ...setup,
    activities: setup.activities.filter((a) => a.id !== id),
    rules: stripTargets(setup.rules, 'activityIds', new Set([id])),
  }
}

/** A lesson only for this group goes; a combined lesson stays for the other groups. */
export function removeGroup(setup: TimetableSetup, id: string): TimetableSetup {
  const goneLessons = new Set<string>()
  const activities = setup.activities.flatMap((a) => {
    if (!a.groupIds.includes(id)) return [a]
    const left = a.groupIds.filter((g) => g !== id)
    if (!left.length) {
      goneLessons.add(a.id)
      return []
    }
    return [{ ...a, groupIds: left }]
  })
  const days = setup.days.map((d) => ({
    ...d,
    breaks: d.breaks.flatMap((b) => {
      if (!b.groupIds?.includes(id)) return [b]
      const left = b.groupIds.filter((g) => g !== id)
      return left.length ? [{ ...b, groupIds: left }] : []
    }),
  }))
  const gone = new Set([id])
  return {
    ...setup,
    days,
    groups: setup.groups.filter((g) => g.id !== id),
    activities,
    rules: stripTargets(stripTargets(setup.rules, 'groupIds', gone), 'activityIds', goneLessons),
    ...(setup.pairings ? { pairings: { ...setup.pairings, groupIds: setup.pairings.groupIds.filter((g) => g !== id) } } : {}),
  }
}

/** Their lessons stay, waiting for someone else to teach them. */
export function removePerson(setup: TimetableSetup, id: string): TimetableSetup {
  return {
    ...setup,
    people: setup.people.filter((p) => p.id !== id),
    activities: setup.activities.map((a) => (a.peopleIds.includes(id) ? { ...a, peopleIds: a.peopleIds.filter((p) => p !== id) } : a)),
    rules: stripTargets(setup.rules, 'peopleIds', new Set([id])),
    ...(setup.pairings ? { pairings: { ...setup.pairings, peopleIds: setup.pairings.peopleIds.filter((p) => p !== id) } } : {}),
  }
}

export function removePlace(setup: TimetableSetup, id: string): TimetableSetup {
  return {
    ...setup,
    places: setup.places.filter((p) => p.id !== id),
    activities: setup.activities.map((a) => {
      if (a.placeId !== id) return a
      const { placeId: _gone, ...rest } = a
      void _gone
      return rest
    }),
    rules: stripTargets(setup.rules, 'placeIds', new Set([id])),
    ...(setup.pairings ? { pairings: { ...setup.pairings, placeIds: setup.pairings.placeIds.filter((p) => p !== id) } } : {}),
  }
}

/** New days, with rules tidied for days and breaks that are no longer there. */
function withDays(setup: TimetableSetup, days: SetupDay[]): TimetableSetup {
  const keptDays = new Set(days.map((d) => d.id))
  const goneDays = new Set(setup.days.map((d) => d.id).filter((id) => !keptDays.has(id)))
  const keptBreaks = new Set(days.flatMap((d) => d.breaks.map((b) => b.id)))
  const goneBreaks = new Set(setup.days.flatMap((d) => d.breaks.map((b) => b.id)).filter((id) => !keptBreaks.has(id)))
  const rules: SetupRule[] = []
  for (const rule of setup.rules) {
    if (rule.kind === 'avoid_after' && goneBreaks.has(String(rule.params.breakId))) continue
    const windows = rule.params.windows
    if ((rule.kind === 'window' || rule.kind === 'availability') && Array.isArray(windows)) {
      const left = windows.filter((w: { dayId?: string }) => !(w?.dayId && goneDays.has(w.dayId)))
      if (left.length !== windows.length) {
        if (left.length) rules.push({ ...rule, params: { ...rule.params, windows: left } })
        continue
      }
    }
    rules.push(rule)
  }
  return { ...setup, days, rules }
}

export const removeDay = (setup: TimetableSetup, id: string) => withDays(setup, setup.days.filter((d) => d.id !== id))

/** Takes the break off one day. Its "not right after" rules go once no day has it. */
export const removeBreak = (setup: TimetableSetup, dayId: string, breakId: string) =>
  withDays(setup, setup.days.map((d) => (d.id === dayId ? { ...d, breaks: d.breaks.filter((b) => b.id !== breakId) } : d)))

/** Saves the week editor: the days as edited, and the lesson length. */
export const applyWeekEdit = (setup: TimetableSetup, days: SetupDay[], defaultMinutes: number): TimetableSetup => ({
  ...withDays(setup, days),
  defaultMinutes,
})

export type WeekProblem = 'noDays' | 'tooManyDays' | 'noLabel' | 'badRange' | 'badBreak' | 'sameDay' | 'sameName'

const nameKey = (label: string) => label.trim().toLowerCase()

/** The day "Add a day" makes: the first day number (1 to 7) no day has, and a name no day has. A school
 * gets that weekday; the others get the first free "Day n" from n = days + 1. Null once all 7 are in use. */
export function nextDay(
  days: SetupDay[],
  template: TimetableSetup['template'],
  dayName: (n: number) => string,
  weekdayName: (iso: number) => string,
): { iso: number; label: string } | null {
  const usedIso = new Set(days.map((d) => d.iso))
  const iso = [1, 2, 3, 4, 5, 6, 7].find((n) => !usedIso.has(n))
  if (iso === undefined) return null
  if (template === 'school') return { iso, label: weekdayName(iso) }
  const usedNames = new Set(days.map((d) => nameKey(d.label)))
  // Only so many names are taken, so one of the next (taken + 1) numbers is free.
  for (let n = days.length + 1; n <= days.length + 1 + usedNames.size; n += 1) {
    const label = dayName(n)
    if (!usedNames.has(nameKey(label))) return { iso, label }
  }
  return null
}

/** What would make the edited week unusable, or null. */
export function weekProblem(days: SetupDay[], template: TimetableSetup['template']): WeekProblem | null {
  if (!days.length) return 'noDays'
  if (template !== 'school' && days.length > 7) return 'tooManyDays'
  for (const day of days) {
    if (!day.label.trim()) return 'noLabel'
    if (!day.ranges.length || day.ranges.some((r) => !(r.endMin > r.startMin))) return 'badRange'
    for (const b of day.breaks) {
      if (!b.label.trim()) return 'noLabel'
      if (!(b.endMin > b.startMin)) return 'badBreak'
    }
  }
  // The solver keys days by number, so two days can never share one, whatever the template.
  if (new Set(days.map((d) => d.iso)).size !== days.length) return 'sameDay'
  if (new Set(days.map((d) => nameKey(d.label))).size !== days.length) return 'sameName'
  return null
}

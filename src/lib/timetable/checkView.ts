// What the Check screen's cards show, worked out from the setup: days grouped by shape, break chips,
// the lessons table and a line per person. Display only: the quick check's arithmetic comes from the
// backend. Pure: the app copies this file.

import type { SetupDay, TimetableSetup } from './types'
import { dayRibbon } from './ribbon'
import { listText, plural } from './text'
import { timeSpan } from './time'

const byStart = <T extends { startMin: number }>(list: T[]) => [...list].sort((a, b) => a.startMin - b.startMin)

const shapeKey = (day: SetupDay) =>
  JSON.stringify({
    r: byStart(day.ranges).map((r) => [r.startMin, r.endMin]),
    b: byStart(day.breaks).map((b) => [b.label, b.startMin, b.endMin, [...(b.groupIds ?? [])].sort()]),
  })

/** "Monday to Thursday" for three or more days next to each other, else "Monday and Wednesday". */
export function daysLabel(some: SetupDay[], all: SetupDay[]): string {
  const at = some.map((d) => all.findIndex((x) => x.id === d.id))
  const together = at.every((v, i) => i === 0 || v === at[i - 1] + 1)
  if (some.length >= 3 && together) return `${some[0].label} to ${some[some.length - 1].label}`
  return listText(some.map((d) => d.label))
}

/** Lesson time in a day: its ranges added up. */
export const dayMinutes = (day: Pick<SetupDay, 'ranges'>) => day.ranges.reduce((n, r) => n + Math.max(0, r.endMin - r.startMin), 0)

export interface DayGroup {
  key: string
  days: SetupDay[]
  /** "Monday to Thursday" */
  label: string
  /** "8:30 to 3:00", or "" with no hours yet */
  hours: string
}

/** Days with the same hours and breaks, together, in the order the week has them. */
export function dayGroups(days: SetupDay[]): DayGroup[] {
  const groups = new Map<string, SetupDay[]>()
  for (const day of days) {
    const key = shapeKey(day)
    groups.set(key, [...(groups.get(key) ?? []), day])
  }
  return [...groups.entries()].map(([key, some]) => ({
    key,
    days: some,
    label: daysLabel(some, days),
    hours: byStart(some[0].ranges).map((r) => timeSpan(r.startMin, r.endMin)).join(', '),
  }))
}

/** Each break once: "Recess 9:50 to 10:05", plus its days when it is not every day. */
export function breakChips(days: SetupDay[]): { key: string; text: string }[] {
  const found = new Map<string, { label: string; startMin: number; endMin: number; days: SetupDay[] }>()
  for (const day of days) {
    for (const b of day.breaks) {
      const key = `${b.label}|${b.startMin}|${b.endMin}`
      const entry = found.get(key) ?? { label: b.label, startMin: b.startMin, endMin: b.endMin, days: [] }
      if (!entry.days.includes(day)) entry.days.push(day)
      found.set(key, entry)
    }
  }
  return byStart([...found.entries()].map(([key, e]) => ({ key, ...e }))).map((e) => ({
    key: e.key,
    text: `${e.label} ${timeSpan(e.startMin, e.endMin)}${e.days.length < days.length ? `, ${daysLabel(e.days, days)}` : ''}`,
  }))
}

/** How many lesson slots the week has. */
export const weekLessonCount = (setup: TimetableSetup) =>
  setup.days.reduce((n, d) => n + dayRibbon(d, setup.defaultMinutes).filter((r) => r.kind === 'lesson').length, 0)

export interface LessonCell {
  /** Lessons a week. */
  count: number
  activityIds: string[]
  /** Taken with another class (a combined lesson). */
  together: boolean
  /** Runs at the same time as another lesson (a split class). */
  split: boolean
}

export interface LessonsRow {
  group: { id: string; name: string }
  /** Keyed by lesson name. */
  cells: Map<string, LessonCell>
  total: number
}

/** Classes by subjects: each cell is that class's lessons of that name each week. */
export function lessonsGrid(setup: TimetableSetup): { columns: string[]; rows: LessonsRow[] } {
  const columns: string[] = []
  for (const a of setup.activities) if (!columns.includes(a.name)) columns.push(a.name)
  const rows = setup.groups.map((group) => {
    const cells = new Map<string, LessonCell>()
    let total = 0
    for (const a of setup.activities) {
      if (!a.groupIds.includes(group.id)) continue
      const cell = cells.get(a.name) ?? { count: 0, activityIds: [], together: false, split: false }
      cell.count += a.perWeek
      cell.activityIds.push(a.id)
      if (a.groupIds.length > 1) cell.together = true
      if (a.parallelGroup) cell.split = true
      cells.set(a.name, cell)
      total += a.perWeek
    }
    return { group, cells, total }
  })
  return { columns, rows }
}

const unique = <T>(list: T[]) => [...new Set(list)]

/** "Homeroom · Math, Grade 4 · at most 5 a day". `groupsLabel` is the template's word, like "Classes". */
export function personSummary(person: TimetableSetup['people'][number], setup: TimetableSetup, groupsLabel: string): string {
  const parts: string[] = []
  if (person.role?.trim()) parts.push(person.role.trim())
  const lessons = setup.activities.filter((a) => a.peopleIds.includes(person.id))
  if (lessons.length) {
    const groupIds = new Set(lessons.flatMap((a) => a.groupIds))
    const groups = setup.groups.filter((g) => groupIds.has(g.id))
    const word = groupsLabel.toLowerCase()
    const who =
      setup.groups.length > 1 && groups.length === setup.groups.length ? `all ${word}`
        : groups.length > 3 ? `${groups.length} ${word}`
          : listText(groups.map((g) => g.name))
    const names = listText(unique(lessons.map((a) => a.name)))
    parts.push(who ? `${names}, ${who}` : names)
  }
  if (person.maxPerDay != null) parts.push(`at most ${person.maxPerDay} a day`)
  if (person.maxPerWeek != null) parts.push(`at most ${person.maxPerWeek} a week`)
  if (person.maxDaysPerWeek != null) parts.push(`on at most ${plural(person.maxDaysPerWeek, 'day', 'days')} a week`)
  return parts.join(' · ')
}

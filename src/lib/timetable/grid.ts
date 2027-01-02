// The timetable as a grid: a row for each start time and each break, a column for each day, for one
// class, teacher or room. Pure: the web draws it with drag and click swaps, the share page read only,
// and the app copies this file.

import { groupByView, sessionKey } from './sessions'
import { listText } from './text'
import { clock } from './time'
import type { SetupBreak, SetupDay, TimetableSession, TimetableSetup, TimetableViewKind } from './types'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export interface GridDay {
  iso: number
  label: string
}

export interface GridLesson {
  key: string
  title: string
  /** Who or what else: the teacher in a class's week, the classes in a teacher's. */
  sub: string
  /** Tailwind background and text classes, the same for a subject everywhere. */
  colour: string
  day: number
  startMin: number
  endMin: number
}

export type GridCell =
  | { kind: 'lessons'; lessons: GridLesson[]; span: number }
  /** Inside the day's hours, with nothing on. */
  | { kind: 'free' }
  /** Outside the day's hours, or during a break that has its own row. */
  | { kind: 'off' }
  /** Under a longer lesson that started in a row above. Draw nothing. */
  | { kind: 'covered' }
  | { kind: 'break'; label: string }

export interface GridRow {
  key: string
  kind: 'lesson' | 'break'
  startMin: number
  /** "8:30" for a lesson row, the break's name for a break row. */
  label: string
  /** The break's start time; empty for a lesson row. */
  time: string
  cells: GridCell[]
}

export interface ScheduleGridModel {
  days: GridDay[]
  rows: GridRow[]
  lessonCount: number
}

// Pastels for subjects, the mockup's family. No violet (it means AI), no cyan (the buttons).
const PALETTE = [
  'bg-blue-100 text-blue-900',
  'bg-amber-100 text-amber-900',
  'bg-pink-100 text-pink-900',
  'bg-green-100 text-green-900',
  'bg-teal-100 text-teal-900',
  'bg-orange-100 text-orange-900',
  'bg-sky-100 text-sky-900',
  'bg-lime-100 text-lime-900',
  'bg-rose-100 text-rose-900',
  'bg-slate-200 text-slate-800',
  'bg-yellow-100 text-yellow-900',
  'bg-emerald-100 text-emerald-900',
]

/** A subject's colour: the setup's subjects take the palette in order, so the first dozen never share one. */
export function lessonColour(name: string, setup: Pick<TimetableSetup, 'activities'>): string {
  const names = [...new Set(setup.activities.map((a) => a.name))]
  const at = names.indexOf(name)
  if (at >= 0) return PALETTE[at % PALETTE.length]
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

/** What the picker under the view switch lists: the classes, teachers, rooms or days. */
export function viewChoices(setup: TimetableSetup, view: TimetableViewKind): { id: string; name: string }[] {
  switch (view) {
    case 'class':
      return setup.groups.map((g) => ({ id: g.id, name: g.name }))
    case 'teacher':
      return setup.people.map((p) => ({ id: p.id, name: p.name }))
    case 'room':
      return setup.places.map((p) => ({ id: p.id, name: p.name }))
    case 'day':
      return setup.days.map((d) => ({ id: d.id, name: d.label }))
  }
}

type Day = GridDay & Pick<SetupDay, 'ranges' | 'breaks'>

function gridDays(setup: TimetableSetup, sessions: TimetableSession[]): Day[] {
  const days: Day[] = setup.days.map((d) => ({ iso: d.iso, label: d.label, ranges: d.ranges, breaks: d.breaks }))
  for (const iso of new Set(sessions.map((s) => s.day))) {
    if (days.some((d) => d.iso === iso)) continue
    const label = setup.template === 'school' ? (WEEKDAYS[iso - 1] ?? `Day ${iso}`) : `Day ${iso}`
    days.push({ iso, label, ranges: [], breaks: [] })
  }
  return days.sort((a, b) => a.iso - b.iso)
}

export function scheduleGrid(setup: TimetableSetup, sessions: TimetableSession[], view: TimetableViewKind, id: string): ScheduleGridModel {
  const allDays = gridDays(setup, sessions)
  const days = allDays.map(({ iso, label }) => ({ iso, label }))
  if (sessions.length === 0) return { days, rows: [], lessonCount: 0 }

  const shown = groupByView(sessions, setup, view, id)
  const firstStart = Math.min(...sessions.map((s) => s.startMin))
  const lastEnd = Math.max(...sessions.map((s) => s.endMin))

  // Breaks for everyone, or for this class. A teacher's or room's week shows only the school's own.
  const applies = (b: SetupBreak) => !b.groupIds?.length || (view === 'class' && b.groupIds.includes(id))

  // Rows: every start time in the whole timetable, so they stay put when another class is picked,
  // and the breaks between the first lesson and the last.
  type RowHead = Omit<GridRow, 'cells'> & { endMin?: number }
  const heads = new Map<string, RowHead>()
  for (const start of new Set(sessions.map((s) => s.startMin))) {
    heads.set(`L${start}`, { key: `L${start}`, kind: 'lesson', startMin: start, label: clock(start), time: '' })
  }
  for (const day of allDays) {
    for (const b of day.breaks) {
      if (!applies(b) || b.startMin < firstStart || b.startMin >= lastEnd) continue
      const key = `B${b.startMin}|${b.label}`
      if (!heads.has(key)) heads.set(key, { key, kind: 'break', startMin: b.startMin, label: b.label, time: clock(b.startMin) })
    }
  }
  const rows = [...heads.values()].sort((a, b) => a.startMin - b.startMin || (a.kind === b.kind ? 0 : a.kind === 'break' ? -1 : 1))

  const activity = new Map(setup.activities.map((a) => [a.id, a]))
  const groupName = new Map(setup.groups.map((g) => [g.id, g.name]))
  const personName = new Map(setup.people.map((p) => [p.id, p.name]))
  const groupsOf = (s: TimetableSession) => {
    const ids = activity.get(s.courseId)?.groupIds ?? []
    return ids.includes(s.classGroupId) ? ids : [s.classGroupId]
  }
  const names = (ids: string[]) => ids.map((g) => groupName.get(g) ?? '').filter(Boolean)
  const subOf = (s: TimetableSession): string => {
    const teacher = personName.get(s.teacherId) ?? ''
    if (view === 'class') {
      const others = names(groupsOf(s).filter((g) => g !== id))
      return [teacher, others.length ? `with ${listText(others)}` : ''].filter(Boolean).join(' · ')
    }
    if (view === 'teacher') return listText(names(groupsOf(s)))
    return [listText(names(groupsOf(s))), teacher].filter(Boolean).join(' · ')
  }
  const lessonOf = (s: TimetableSession): GridLesson => {
    const title = activity.get(s.courseId)?.name || s.courseName || 'Lesson'
    return { key: sessionKey(s), title, sub: subOf(s), colour: lessonColour(title, setup), day: s.day, startMin: s.startMin, endMin: s.endMin }
  }

  const within = (ranges: { startMin: number; endMin: number }[], t: number) => ranges.some((r) => t >= r.startMin && t < r.endMin)
  const open = (day: Day, t: number) =>
    (day.ranges.length ? within(day.ranges, t) : t >= firstStart && t < lastEnd) && !within(day.breaks.filter(applies), t)

  const startsAt = (day: Day, row: RowHead) =>
    row.kind === 'lesson' ? shown.filter((s) => s.day === day.iso && s.startMin === row.startMin) : []

  const cells: GridCell[][] = rows.map(() => [])
  allDays.forEach((day, d) => {
    rows.forEach((row, r) => {
      if (cells[r][d]) return
      const here = startsAt(day, row)
      if (here.length) {
        const end = Math.max(...here.map((s) => s.endMin))
        let span = 1
        // A longer lesson covers the rows below it, until a row where something else starts.
        for (let k = r + 1; k < rows.length && rows[k].startMin < end && startsAt(day, rows[k]).length === 0; k++) {
          cells[k][d] = { kind: 'covered' }
          span += 1
        }
        cells[r][d] = { kind: 'lessons', lessons: here.map(lessonOf), span }
        return
      }
      if (row.kind === 'break') {
        const has = day.breaks.some((b) => applies(b) && b.startMin === row.startMin && b.label === row.label)
        if (has) {
          cells[r][d] = { kind: 'break', label: row.label }
          return
        }
      }
      cells[r][d] = open(day, row.startMin) ? { kind: 'free' } : { kind: 'off' }
    })
  })

  return {
    days,
    rows: rows.map(({ key, kind, startMin, label, time }, r) => ({ key, kind, startMin, label, time, cells: cells[r] })),
    lessonCount: shown.length,
  }
}

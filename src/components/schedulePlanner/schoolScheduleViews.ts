// Pure helpers behind the /school-schedule page: reading filters out of the
// URL, narrowing the published sessions, and shaping them into the columns
// TimetableGrid draws — one per teacher / class / room for a single day, or
// one per weekday for a single teacher / class / room.
//
// A combined lesson (Gym for Grade 1 and Grade 2 together) comes once per
// class. The class view draws each copy in its class; the teacher and room
// views draw it once, naming both classes (lib/combinedLessons.ts).

import { format } from 'date-fns'
import type { MySchedule, PublishedSession } from '@/services/types/schedulePlanner'
import type { TimetableBlock, TimetableColumn, TimetableSession } from './TimetableGrid'
import { breaksForColumn, groupIdsOf } from '@/lib/scheduleBreaks'
import { lessonClassIds, lessonClassesText, uniqueLessons } from '@/lib/combinedLessons'
import { closureOn, dateForDay, weekDaysFor } from './myScheduleUtils'
import { dayLabel } from './timeUtils'

export type ViewBy = 'teacher' | 'class' | 'room'

export const VIEW_BY_OPTIONS: { key: ViewBy; label: string; singular: string }[] = [
  { key: 'teacher', label: 'Teachers', singular: 'Teacher' },
  { key: 'class', label: 'Classes', singular: 'Class' },
  { key: 'room', label: 'Rooms', singular: 'Room' },
]

export const isViewBy = (value: string): value is ViewBy =>
  VIEW_BY_OPTIONS.some((o) => o.key === value)

/** Sessions without a room still need a column in the room view. */
export const NO_ROOM = 'No room'

export interface ScheduleFilters {
  classes: string[]
  teachers: string[]
  courses: string[]
  query: string
  /** Only the signed-in teacher's own periods. */
  mine: boolean
}

// Multi-selects live in the URL as comma-separated names.
export const parseList = (raw: string): string[] =>
  raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : []

export const joinList = (items: string[]): string | null =>
  items.length > 0 ? items.join(',') : null

export const hasActiveFilters = (f: ScheduleFilters): boolean =>
  f.classes.length > 0 || f.teachers.length > 0 || f.courses.length > 0 || f.query !== '' || f.mine

/** "Grade 2" before "Grade 10", "JK" and "SK" wherever the alphabet puts them. */
export const distinctSorted = (values: string[]): string[] =>
  [...new Set(values)].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  )

export const entityName = (s: PublishedSession, by: ViewBy): string => {
  if (by === 'teacher') return s.teacherName
  if (by === 'class') return s.classGroupName
  return s.roomName || NO_ROOM
}

/** Distinct column subjects for a view, with the roomless bucket last. */
export const entityNames = (sessions: PublishedSession[], by: ViewBy): string[] => {
  const names = distinctSorted(sessions.map((s) => entityName(s, by)))
  return names.includes(NO_ROOM) ? [...names.filter((n) => n !== NO_ROOM), NO_ROOM] : names
}

export const applyFilters = (
  sessions: PublishedSession[],
  f: ScheduleFilters,
  userId: string | null
): PublishedSession[] => {
  const q = f.query.trim().toLowerCase()
  return sessions.filter((s) => {
    if (f.mine && s.teacherUserId !== userId) return false
    if (f.classes.length > 0 && !f.classes.includes(s.classGroupName)) return false
    if (f.teachers.length > 0 && !f.teachers.includes(s.teacherName)) return false
    if (f.courses.length > 0 && !f.courses.includes(s.courseName)) return false
    if (q) {
      const haystack = [s.courseName, s.classGroupName, s.teacherName, s.roomName ?? '']
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })
}

/**
 * The rows a view draws, after the filters: the class view has a combined
 * lesson in each of its classes, the teacher and room views have it once.
 */
export const rowsForView = (sessions: PublishedSession[], by: ViewBy): PublishedSession[] =>
  by === 'class' ? sessions : uniqueLessons(sessions)

/**
 * What a card says beneath the course, given what the column already names.
 * A teacher's column needn't repeat the teacher; a room's column needn't
 * repeat the room.
 */
const toTimetableSession = (
  s: PublishedSession,
  by: ViewBy,
  userId: string | null
): TimetableSession => ({
  id: s.sessionId,
  startMin: s.startMin,
  endMin: s.endMin,
  course: s.courseName,
  lines:
    by === 'teacher'
      ? [lessonClassesText(s)]
      : by === 'class'
        ? [s.teacherName]
        : [lessonClassesText(s), s.teacherName],
  room: by === 'room' ? null : s.roomName,
  mine: Boolean(userId) && s.teacherUserId === userId,
})

/**
 * Breaks to draw in a column, from the class groups it covers that day: a
 * class's own, the classes a teacher teaches that day, or the classes in a
 * room's periods. Same-time breaks become one strip, and one that only some of
 * those classes take is faint (scheduleBreaks.ts).
 */
const blocksFor = (data: MySchedule, day: number, groupIds: string[]): TimetableBlock[] => {
  const names = new Map(data.sessions.map((s) => [s.classGroupId, s.classGroupName]))
  return breaksForColumn(data.fixedBlocks, day, groupIds, (id) => names.get(id))
}

/**
 * The classes a column's periods are for: a class column's own class, or
 * every class of the lessons in a teacher's or a room's column.
 */
const columnGroupIds = (rows: PublishedSession[], by: ViewBy): string[] =>
  by === 'class' ? groupIdsOf(rows) : [...new Set(rows.flatMap(lessonClassIds))]

const fillableOn = (data: MySchedule, day: number) =>
  data.dayTemplates.find((d) => d.dayOfWeek === day)?.fillableRanges

/** One day, one column per teacher / class / room that has a period that day. */
export const dayColumns = (
  data: MySchedule,
  sessions: PublishedSession[],
  day: number,
  by: ViewBy,
  userId: string | null,
  isToday: boolean
): TimetableColumn[] => {
  const daySessions = rowsForView(sessions, by).filter((s) => s.dayOfWeek === day)
  const closure = closureOn(data.closures, dateForDay(data.weekStart, day))
  return entityNames(daySessions, by).map((name) => {
    const own = daySessions.filter((s) => entityName(s, by) === name)
    return {
      key: name,
      label: name,
      sessions: own.map((s) => toTimetableSession(s, by, userId)),
      fixedBlocks: blocksFor(data, day, columnGroupIds(own, by)),
      fillableRanges: fillableOn(data, day),
      closure: closure?.title ?? null,
      today: isToday,
    }
  })
}

/** One teacher / class / room, one column per school day of the week. */
export const weekColumns = (
  data: MySchedule,
  sessions: PublishedSession[],
  by: ViewBy,
  focus: string,
  userId: string | null,
  todayIso: number
): TimetableColumn[] => {
  const own = rowsForView(sessions, by).filter((s) => entityName(s, by) === focus)
  // A class takes its breaks whether or not it has a period that day.
  const classGroupIds = by === 'class' ? groupIdsOf(own).slice(0, 1) : null
  return weekDaysFor(data).map((day) => {
    const date = dateForDay(data.weekStart, day)
    const daySessions = own.filter((s) => s.dayOfWeek === day)
    return {
      key: String(day),
      label: dayLabel(day),
      sublabel: format(date, 'MMM d'),
      sessions: daySessions.map((s) => toTimetableSession(s, by, userId)),
      fixedBlocks: blocksFor(data, day, classGroupIds ?? columnGroupIds(daySessions, by)),
      fillableRanges: fillableOn(data, day),
      closure: closureOn(data.closures, date)?.title ?? null,
      today: day === todayIso,
    }
  })
}

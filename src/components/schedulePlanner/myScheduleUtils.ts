// Helpers shared by the schedule surfaces (navbar menu, dashboard hero,
// /my-schedule and /school-schedule pages).

import type {
  FixedBlock,
  MySchedule,
  PublishedSession,
  ScheduleClosure,
} from '@/services/types/schedulePlanner'
import { breaksForColumn } from '@/lib/scheduleBreaks'
import { lessonClassIds, lessonClasses, lessonClassesText, uniqueLessons } from '@/lib/combinedLessons'
import type { GridFixedBlock, GridSession } from './WeeklyGrid'

/** The whole-school timetable page, open to every staff member. */
export const SCHOOL_SCHEDULE_PATH = '/school-schedule'

/** ISO weekday, Monday = 1 … Sunday = 7 (JS getDay() puts Sunday at 0). */
export const isoDayOf = (date: Date): number => (date.getDay() === 0 ? 7 : date.getDay())

/** yyyy-mm-dd in local time, matching the school calendar's date-only values. */
export const toIsoDate = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The closure covering a date, if the school is closed that day. */
export const closureOn = (
  closures: ScheduleClosure[],
  date: Date
): ScheduleClosure | null => {
  const iso = toIsoDate(date)
  return closures.find((c) => c.startDate <= iso && iso <= c.endDate) ?? null
}

/** "Winter break, until Friday, January 1", or its name alone on its last day. */
export const closureLine = (closure: ScheduleClosure, today: Date): string => {
  if (closure.endDate <= toIsoDate(today)) return closure.title
  const last = new Date(`${closure.endDate}T12:00:00`)
  return `${closure.title}, until ${last.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })}`
}

const DAYS_AHEAD = 100

/**
 * The first day after today with classes on it: past the rest of a closure,
 * weekends and any closure right behind it. Null when none is near (summer).
 */
export const nextSchoolDay = (
  data: Pick<MySchedule, 'sessions' | 'closures'>,
  today: Date
): { date: Date; label: string; sessions: PublishedSession[] } | null => {
  for (let ahead = 1; ahead <= DAYS_AHEAD; ahead++) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + ahead, 12)
    const sessions = closureOn(data.closures, date) ? [] : sessionsOn(data.sessions, isoDayOf(date))
    if (sessions.length > 0) {
      return { date, label: date.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' }), sessions }
    }
  }
  return null
}

/** The Monday-based date for each weekday of the week `weekStart` begins. */
export const dateForDay = (weekStart: string, day: number): Date => {
  const d = new Date(`${weekStart}T00:00:00`)
  d.setDate(d.getDate() + (day - 1))
  return d
}

export const sessionsOn = (sessions: PublishedSession[], day: number): PublishedSession[] =>
  sessions.filter((s) => s.dayOfWeek === day).sort((a, b) => a.startMin - b.startMin)

/**
 * The whole-school picture at a moment: every lesson in progress, and every
 * lesson in the next period to start. Classes run on staggered bells, so
 * "next" is whatever begins soonest after `nowMin`, not a fixed period number.
 * A combined lesson, which the whole-school store has once per class, is one
 * lesson here, so its teacher is listed once (lib/combinedLessons.ts).
 */
export const periodsAround = (
  rows: PublishedSession[],
  nowMin: number
): { now: PublishedSession[]; next: PublishedSession[] } => {
  const byTeacher = (a: PublishedSession, b: PublishedSession) =>
    a.teacherName.localeCompare(b.teacherName)
  const sessions = uniqueLessons(rows)
  const now = sessions.filter((s) => s.startMin <= nowMin && nowMin < s.endMin).sort(byTeacher)
  const upcoming = sessions.filter((s) => s.startMin > nowMin)
  const nextStart = upcoming.length > 0 ? Math.min(...upcoming.map((s) => s.startMin)) : null
  const next = upcoming.filter((s) => s.startMin === nextStart).sort(byTeacher)
  return { now, next }
}

/** Days the teacher actually teaches, in order. */
export const teachingDays = (sessions: PublishedSession[]): number[] =>
  [...new Set(sessions.map((s) => s.dayOfWeek))].sort((a, b) => a - b)

/**
 * Columns for a week view: the school's configured days, so a light week
 * still shows the full grid rather than two lonely columns; else days taught.
 */
export const weekDaysFor = (data: MySchedule): number[] => {
  const configured = data.dayTemplates
    .filter((d) => d.fillableRanges.length > 0)
    .map((d) => d.dayOfWeek)
    .sort((a, b) => a - b)
  return configured.length > 0 ? configured : teachingDays(data.sessions)
}

/** The classes a lesson is for, as the teacher's own views write them: "Grade 1 and Grade 2". */
export const sessionClassLine = (s: PublishedSession): string => lessonClassesText(s)

export const toGridSession = (s: PublishedSession): GridSession => ({
  id: s.sessionId,
  day: s.dayOfWeek,
  startMin: s.startMin,
  endMin: s.endMin,
  title: s.courseName,
  subtitle: sessionClassLine(s),
  roomName: s.roomName,
})

/**
 * One day's breaks for a teacher: the whole school's and those of every class
 * of the lessons they teach that day, so a combined lesson counts the breaks
 * of all its classes. Same-time breaks become one strip; one that only some of
 * those classes take is a faint strip, since the teacher may be teaching
 * another class through it (lib/scheduleBreaks.ts).
 */
export const breaksForDay = (blocks: FixedBlock[], day: number, sessionsThatDay: PublishedSession[]) => {
  const names = new Map<string, string>()
  for (const s of sessionsThatDay) {
    const ids = lessonClassIds(s)
    const labels = lessonClasses(s)
    ids.forEach((id, i) => {
      if (!names.has(id)) names.set(id, (ids.length === labels.length ? labels[i] : undefined) ?? s.classGroupName)
    })
  }
  const groupIds = [...new Set(sessionsThatDay.flatMap(lessonClassIds))]
  return breaksForColumn(blocks, day, groupIds, (id) => names.get(id))
}

/** Breaks to draw on a teacher's week grid, each day by `breaksForDay`. */
export const toGridFixedBlocks = (blocks: FixedBlock[], sessions: PublishedSession[]): GridFixedBlock[] => {
  const days = [...new Set(blocks.map((b) => b.dayOfWeek))]
  return days.flatMap((day) =>
    breaksForDay(blocks, day, sessions.filter((s) => s.dayOfWeek === day)).map((b) => ({ ...b, day }))
  )
}

/** Vertical bounds of the grid: the school's open hours, else the sessions. */
export const timeBounds = (data: MySchedule): [number, number] => {
  const ranges = data.dayTemplates.flatMap((d) => d.fillableRanges)
  if (ranges.length > 0) {
    return [Math.min(...ranges.map((r) => r.startMin)), Math.max(...ranges.map((r) => r.endMin))]
  }
  if (data.sessions.length > 0) {
    return [
      Math.min(...data.sessions.map((s) => s.startMin)),
      Math.max(...data.sessions.map((s) => s.endMin)),
    ]
  }
  return [480, 930]
}

export const fillableByDay = (data: MySchedule): Record<number, { startMin: number; endMin: number }[]> => {
  const map: Record<number, { startMin: number; endMin: number }[]> = {}
  for (const d of data.dayTemplates) map[d.dayOfWeek] = d.fillableRanges
  return map
}

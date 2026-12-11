// src/lib/bells/resolve.ts
// What rings, and when. `bellsForDate` is the same rule as the server's
// services/bells/resolve.js; the two must agree.

import { addDays, isoDayOf } from './clock'
import type { BellSchedule, DayBell, DayReason, SchoolNow } from './types'

const inOrder = <T extends DayBell>(bells: readonly T[]): T[] =>
  [...bells]
    .sort((a, b) => a.timeMin - b.timeMin || a.label.localeCompare(b.label))
    .filter((b, i, all) => i === 0 || all[i - 1].timeMin !== b.timeMin)

export type DayBells = { bells: DayBell[]; reason: DayReason; title?: string }

/** The bells of one date in order, one to a minute; or why there are none. */
export const bellsForDate = (s: Pick<BellSchedule, 'enabled' | 'bells' | 'days' | 'closed'>, date: string): DayBells => {
  if (!s.enabled) return { bells: [], reason: 'paused' }
  const day = s.days.find((d) => d.date === date)
  if (day) return day.silent ? { bells: [], reason: 'silent_day' } : { bells: inOrder(day.bells), reason: 'day_change' }
  const closed = s.closed.find((c) => c.date === date)
  if (closed) return { bells: [], reason: 'closed', title: closed.title }
  const isoDay = isoDayOf(date)
  return { bells: inOrder(s.bells.filter((b) => b.days.includes(isoDay))), reason: 'normal' }
}

/** One bell's one ring. A bell rings once for each of these, whatever happens. */
export const fireKey = (date: string, timeMin: number): string => `${date}|${timeMin}`

/** A bell this late still rings (the device was asleep); any later, it's missed. */
export const LATE_LIMIT_SEC = 60

/**
 * The bell to ring now, at most one, and the ones it's too late for.
 * @param sinceSec bells before this second of today are neither: the device wasn't ringing yet
 */
export const dueBells = (
  s: BellSchedule,
  now: SchoolNow,
  fired: ReadonlySet<string>,
  sinceSec: number,
): { ring: DayBell | null; lateSec: number; missed: DayBell[] } => {
  const past = bellsForDate(s, now.date).bells.filter(
    (b) => b.timeMin * 60 <= now.secOfDay && b.timeMin * 60 >= sinceSec && !fired.has(fireKey(now.date, b.timeMin)),
  )
  const last = past[past.length - 1]
  const lateSec = last ? now.secOfDay - last.timeMin * 60 : 0
  const ring = last && lateSec <= LATE_LIMIT_SEC ? last : null
  return { ring, lateSec: ring ? lateSec : 0, missed: ring ? past.slice(0, -1) : past }
}

export type NextBell = { date: string; bell: DayBell }

export const nextBell = (s: BellSchedule, now: SchoolNow, daysAhead = 14): NextBell | null => {
  for (let i = 0; i <= daysAhead; i += 1) {
    const date = addDays(now.date, i)
    const bell = bellsForDate(s, date).bells.find((b) => i > 0 || b.timeMin * 60 > now.secOfDay)
    if (bell) return { date, bell }
  }
  return null
}

/** Yesterday's keys stay, so a clock put back an hour can't ring a bell twice. */
export const pruneFired = (fired: Iterable<string>, today: string): string[] => {
  const yesterday = addDays(today, -1)
  return [...fired].filter((key) => key.slice(0, 10) >= yesterday)
}

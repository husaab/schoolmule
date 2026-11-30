// src/lib/muley/format.ts
// How a cell of Muley's table card reads. The backend sends typed values for
// a column with a `format` (an ISO day, a range of days, a percent as a
// number or already written as "72.7%"); this turns them into what a person
// reads. A stored conversation
// from before formats existed has no `format` and its strings come already
// written, so they show exactly as they were sent.

import type { CellFormat } from './types'

const EMPTY = '—'
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
// "2026-12-21 – 2027-01-01", with an en dash, an em dash, a hyphen or "to" between them.
const RANGE = /^(\d{4}-\d{2}-\d{2})\s+(?:–|—|-|to)\s+(\d{4}-\d{2}-\d{2})$/i
const NUMBER = /^-?\d+(?:\.\d+)?$/
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Today as YYYY-MM-DD on this device. */
const localToday = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/**
 * A calendar day read at noon UTC and only ever read back in UTC, so no time
 * zone can move it to the day before or after. Null for anything that isn't a
 * real day ("2026-02-31").
 */
function parseDay(iso: string): Date | null {
  const match = DAY.exec(iso.trim())
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day, 12))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date
}

const yearOf = (today: string | undefined) => {
  const match = DAY.exec(today ?? '') ?? DAY.exec(localToday())
  return match ? Number(match[1]) : new Date().getFullYear()
}

// Built by hand rather than with Intl, so every runtime (the browser, Node,
// the app's Hermes) writes the same words.
const write = (date: Date, thisYear: number, weekday: boolean) => {
  const day = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`
  const dated = weekday ? `${WEEKDAYS[date.getUTCDay()]}, ${day}` : day
  return date.getUTCFullYear() === thisYear ? dated : `${dated}, ${date.getUTCFullYear()}`
}

/** "Mon, Nov 30" (", 2025" only outside this year). Anything that isn't an ISO day is returned as it came. */
export function formatDay(iso: string, today?: string): string {
  const date = parseDay(iso)
  return date ? write(date, yearOf(today), true) : iso
}

/** "Dec 21 – Jan 1" (a year only on a day outside this year); one day for a range that starts and ends on it. */
export function formatDayRange(from: string, to: string, today?: string): string {
  const start = parseDay(from)
  const end = parseDay(to)
  if (!start || !end) return `${from} – ${to}`
  if (start.getTime() === end.getTime()) return formatDay(from, today)
  const thisYear = yearOf(today)
  return `${write(start, thisYear, false)} – ${write(end, thisYear, false)}`
}

const percent = (value: number) => `${Math.round(value * 10) / 10}%`

/**
 * What one table cell reads. `format` is the column's (none on a stored
 * conversation from before formats, whose strings come already written);
 * `today` (YYYY-MM-DD) decides when a date needs its year.
 */
export function formatCell(value: string | number | null | undefined, format?: CellFormat | string | null, today?: string): string {
  if (value === null || value === undefined || value === '') return EMPTY
  switch (format) {
    case 'date':
      return typeof value === 'string' ? formatDay(value, today) : String(value)
    case 'daterange': {
      if (typeof value !== 'string') return String(value)
      const range = RANGE.exec(value.trim())
      if (range) return formatDayRange(range[1], range[2], today)
      return formatDay(value, today)
    }
    case 'percent':
      if (typeof value === 'number') return Number.isFinite(value) ? percent(value) : String(value)
      // An older answer wrote it already ("72.7%", "—"): shown as it came.
      return NUMBER.test(value.trim()) ? percent(Number(value.trim())) : value
    default:
      return String(value)
  }
}

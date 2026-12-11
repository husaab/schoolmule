// src/lib/bells/clock.ts
// The school's clock: what time it is there, whatever the device thinks.

import type { SchoolNow } from './types'

const formatters = new Map<string, Intl.DateTimeFormat>()

const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
    formatters.set(timeZone, f)
  }
  return f
}

/** Monday is 1. */
export const isoDayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay() || 7

export const addDays = (date: string, n: number): string => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const schoolNow = (epochMs: number, timeZone: string): SchoolNow => {
  // "12/14/2026, 10:15:05". Read with a pattern, not formatToParts, which the app's JavaScript engine doesn't have everywhere.
  const m = /(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+):(\d+)/.exec(formatterFor(timeZone).format(new Date(epochMs)))
  if (!m) throw new Error(`No clock for ${timeZone}`)
  const [, month, day, year, hour, minute, second] = m
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  // Midnight is "24" in some engines.
  return { date, isoDay: isoDayOf(date), secOfDay: (Number(hour) % 24) * 3600 + Number(minute) * 60 + Number(second) }
}

export type ClockSample = { sentAt: number; receivedAt: number; serverNow: number }

const MAX_TRIP_MS = 2000
const KEEP = 8
const offsetOf = (s: ClockSample) => s.serverNow - (s.sentAt + s.receivedAt) / 2
const tripOf = (s: ClockSample) => s.receivedAt - s.sentAt

/**
 * Adds an answer from the server to the samples kept. One too slow to trust
 * is left out. One that disagrees with the rest by over two seconds means the
 * device's clock was changed, so only it is kept.
 */
export const addSample = (samples: readonly ClockSample[], sample: ClockSample): ClockSample[] => {
  if (tripOf(sample) < 0 || tripOf(sample) > MAX_TRIP_MS) return [...samples]
  const offset = clockOffset(samples)
  if (offset !== null && Math.abs(offsetOf(sample) - offset) > MAX_TRIP_MS) return [sample]
  return [...samples, sample].slice(-KEEP)
}

/** Server time minus device time, from the sample with the shortest trip. */
export const clockOffset = (samples: readonly ClockSample[]): number | null =>
  samples.length === 0 ? null : offsetOf(samples.reduce((best, s) => (tripOf(s) < tripOf(best) ? s : best)))

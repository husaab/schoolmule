// src/lib/bells/format.ts
// Words for bells: times, days and reasons.

import { schoolNow } from './clock'
import type { DayReason } from './types'

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
/** One letter a day, Monday first. */
export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const

/** 615 is '10:15 a.m.' */
export const clock = (min: number): string => {
  const h = Math.floor(min / 60)
  return `${h % 12 || 12}:${String(min % 60).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`
}

/** 615 is '10:15', for a time input. */
export const toInputTime = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** '10:15' is 615; null when it isn't a time. */
export const fromInputTime = (value: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(value.trim())
  if (!m) return null
  const min = Number(m[1]) * 60 + Number(m[2])
  return Number(m[2]) < 60 && min < 1440 ? min : null
}

const utc = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options })

/** 'Mon, Dec 14' */
export const shortDate = (date: string): string => utc(date, { weekday: 'short', month: 'short', day: 'numeric' })
/** 'Monday, December 14' */
export const longDate = (date: string): string => utc(date, { weekday: 'long', month: 'long', day: 'numeric' })

/** An instant on the school's clock: '9:42 a.m.' */
export const schoolTime = (epochMs: number, timeZone: string): string => clock(Math.floor(schoolNow(epochMs, timeZone).secOfDay / 60))

const joined = (words: readonly string[]): string =>
  words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`

/** 'Monday to Friday', 'Every day', 'Monday and Wednesday' */
export const daysText = (days: readonly number[]): string => {
  const key = [...days].sort((a, b) => a - b).join('')
  if (key === '1234567') return 'Every day'
  if (key === '12345') return 'Monday to Friday'
  if (key === '1234') return 'Monday to Thursday'
  return joined([...days].sort((a, b) => a - b).map((d) => DAY_NAMES[d - 1]))
}

/** Ends a sentence: times already end in a full stop ('8:15 a.m.'). */
export const sentence = (text: string): string => (text.endsWith('.') ? text : `${text}.`)

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** Why nothing rings today, for the bell screen. null: it's an ordinary day with no bells. */
export const quietReason = (reason: DayReason, title?: string): string | null => {
  if (reason === 'paused') return 'All bells are paused'
  if (reason === 'silent_day') return 'Bells are turned off for today'
  if (reason === 'closed') return title || 'The school is closed'
  return null
}

/** '10:15 a.m.' today, 'Monday 8:15 a.m.' this week, 'Mon, Dec 21, 8:15 a.m.' after that. */
export const whenText = (date: string, timeMin: number, today: string): string => {
  if (date === today) return clock(timeMin)
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  if (days === 1) return `tomorrow ${clock(timeMin)}`
  if (days > 0 && days < 7) return `${utc(date, { weekday: 'long' })} ${clock(timeMin)}`
  return `${shortDate(date)}, ${clock(timeMin)}`
}

// src/lib/activityLog.ts
// Admin Panel → Activity log: who changed what at the school, and who signed
// in (GET /api/activity). The server writes the sentences; what is here is
// how a page lists them. Pure, so the web page and the app's screen say the
// same thing (activityLog.test.ts).

import type { AvatarSpec } from '@/services/types/profile'

export interface ActivityPerson {
  /** Null for SchoolMule itself, or an account that was deleted. */
  userId: string | null
  name: string
  avatar: AvatarSpec | null
  photoUrl: string | null
}

export interface ActivityChange {
  label: string
  before: string | null
  after: string | null
  /** The value is private: only that it changed is kept. */
  changed?: boolean
}

export interface ActivityEntry {
  id: string
  /** The school's own day and time: '2027-01-02', '14:05'. */
  day: string
  time: string
  kind: string
  kindLabel: string
  summary: string
  /** The student, when the sentence doesn't name them. */
  about: string | null
  person: ActivityPerson
  throughMuley: boolean
  changes: ActivityChange[]
  /** How many there were; `changes` holds the first few hundred. */
  changeCount: number
}

export interface SignInRecord {
  id: string
  day: string
  time: string
  person: ActivityPerson
  role: string
  ok: boolean
  outcome: string
  /** "Chrome on Windows"; null when it can't be told. */
  device: string | null
}

export interface ActivityFilterChoices {
  kinds: { key: string; label: string }[]
  people: { userId: string; name: string }[]
}

export type ActivityFilters = { kind: string; person: string; from: string; to: string; q: string }
export type SignInFilters = { who: string; failed: boolean; q: string }

export const SIGN_IN_WHO = [
  { value: '', label: 'Everyone' },
  { value: 'staff', label: 'Staff' },
  { value: 'parents', label: 'Parents' },
  { value: 'students', label: 'Students' },
]

/** The query string for one page; what isn't set is left out. */
export function activityQuery(filters: Partial<Record<string, string | boolean | null>>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value === true ? '1' : value)
  }
  const text = query.toString()
  return text && `?${text}`
}

/** The rows under their days, in the order they came. */
export function byDay<T extends { day: string }>(rows: readonly T[]): { day: string; rows: T[] }[] {
  const days: { day: string; rows: T[] }[] = []
  for (const row of rows) {
    const last = days[days.length - 1]
    if (last?.day === row.day) last.rows.push(row)
    else days.push({ day: row.day, rows: [row] })
  }
  return days
}

/** "Today", "Yesterday", or "Friday, January 1, 2027". */
export function dayHeading(day: string, today: string): string {
  if (day === today) return 'Today'
  const at = (key: string) => new Date(`${key}T12:00:00Z`)
  if (at(today).getTime() - at(day).getTime() === 24 * 60 * 60 * 1000) return 'Yesterday'
  return at(day).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** A few changes are shown with their entry; more wait behind a button. */
export const SHOWN_AT_ONCE = 3
export const changesLabel = (entry: Pick<ActivityEntry, 'changeCount'>, open: boolean): string =>
  open ? 'Hide changes' : `Show ${entry.changeCount} changes`

/** What a value is called: nothing there reads "blank". */
export const valueWords = (value: string | null): string => value ?? 'blank'

/** "Maths: blank to 28", "Phone: changed": one change, for a screen reader or a plain line. */
export const changeWords = (c: ActivityChange): string =>
  c.changed ? `${c.label}: changed` : `${c.label}: ${valueWords(c.before)} to ${valueWords(c.after)}`

/** How many of an entry's changes are not in the list, or 0. */
export const changesLeftOut = (entry: Pick<ActivityEntry, 'changes' | 'changeCount'>): number => entry.changeCount - entry.changes.length

export const ACTIVITY_LEAD = 'Who changed what at your school, with the values before and after. Nobody can edit this list.'
export const SIGN_INS_LEAD = 'Who signed in to your school’s accounts, and tries that didn’t work, for the last 90 days.'
/** Under the last entry: before this day only some changes were kept. */
export const ACTIVITY_SINCE = 'Most changes are kept from January 2, 2027 on.'

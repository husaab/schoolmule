// School bells: the office's page (/bells) and the bell device (/bells/device).
import type { BellSchedule, ClosedDay, DayBell, DayChange, WeekBell } from '@/lib/bells/types'

export type Bell = WeekBell & { enabled: boolean; fromTimetable: boolean }

/** What a new or changed bell is sent as. */
export type BellInput = { timeMin: number; days: number[]; label: string; sound: string; ringSeconds: number | null }

export type BellDay = DayChange & { note: string | null }

/**
 * One of the school's own sounds. `url` is signed, for an hour; null when it couldn't be.
 * `durationMs` is the file's length (null for sounds from before it was kept);
 * `startMs` and `endMs` are the part that plays (null: the file's own start or end).
 */
export type BellSound = {
  id: string
  name: string
  bytes: number
  url: string | null
  durationMs: number | null
  startMs: number | null
  endMs: number | null
}

/** The part of a sound that plays, as the office chose it. */
export type BellSoundPart = { startMs: number | null; endMs: number | null }

export type BellDeviceState = 'waiting' | 'offline' | 'stopped' | 'sound_blocked' | 'hidden' | 'running'

export type BellDevice = {
  id: string
  name: string
  platform: 'web' | 'ios' | 'android' | null
  paired: boolean
  /** It was given a code that hasn't been used yet. */
  codeWaiting: boolean
  lastSeenAt: string | null
  health: { state: BellDeviceState; line: string }
  lastRing: { date: string; timeMin: number; at: number | null; lateSec: number } | null
  missed: { date: string; timeMin: number }[]
  /** How the last Ring now or Stop went. */
  command: { id: string; kind: 'ring' | 'stop'; state: 'pending' | 'rang' | 'stopped' | 'failed' | 'expired' } | null
}

export type BellsPage = {
  serverNow: number
  timezone: string
  /** The school's date. */
  today: string
  window: BellSchedule['window']
  settings: { enabled: boolean; rev: number }
  bells: Bell[]
  days: BellDay[]
  closed: ClosedDay[]
  sounds: BellSound[]
  timetable: { name: string } | null
  devices: BellDevice[]
}

/** A new device, or a new code for one: good for ten minutes. */
export type BellPairing = { device: BellDevice; pairingCode: string; expiresAt: string }

export type BellSuggestion = { timeMin: number; days: number[]; label: string }

export type BellRingSent = { commandId: string; expiresAt: string; deviceIds: string[] }

export type { DayBell }

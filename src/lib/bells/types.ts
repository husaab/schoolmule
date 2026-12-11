// src/lib/bells/types.ts
// The bell screen's data. Pure, like everything in lib/bells; the app copies
// the folder unchanged.

/** Times are minutes from midnight, in the school's own time zone. */
export type DayBell = {
  timeMin: number
  label: string
  /** 'builtin:<key>' (sounds.ts) or the id of one of the school's own sounds. */
  sound: string
  /** null: play the sound once. */
  ringSeconds: number | null
}

/** ISO weekdays: Monday is 1. */
export type WeekBell = DayBell & { id: string; days: number[] }

export type DayChange = { date: string; silent: boolean; bells: DayBell[] }

export type ClosedDay = { date: string; reason: 'calendar' | 'outside_year'; title: string }

/** What the server sends a bell device. `bells` holds only the ones that are on. */
export type BellSchedule = {
  rev: number
  timezone: string
  /** false: the school paused every bell. */
  enabled: boolean
  schoolName: string
  /** The days `closed` covers. */
  window: { from: string; to: string }
  bells: WeekBell[]
  days: DayChange[]
  closed: ClosedDay[]
  sounds: { id: string; url: string }[]
}

/** The school's clock at one moment. */
export type SchoolNow = { date: string; isoDay: number; secOfDay: number }

export type DayReason = 'normal' | 'day_change' | 'silent_day' | 'closed' | 'paused'

export type BellCommand = { id: string; kind: 'ring' | 'stop'; sound?: string; ringSeconds?: number | null }

export type SyncAnswer = {
  serverNow: number
  rev: number
  /** This device's name, as the office wrote it. */
  name: string
  command: BellCommand | null
  schedule?: BellSchedule
}

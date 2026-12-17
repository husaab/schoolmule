// src/lib/bells/page.ts
// The School Bells page's sentences, the same on the web and in the app.

import { schoolNow } from './clock'
import { clock, plural, sentence, whenText } from './format'
import { bellsForDate, nextBell } from './resolve'
import { MAX_WHOLE_MS, soundPart } from './ring'
import type { BellDevice, BellDeviceState, BellsPage } from '@/services/types/bells'
import type { BellSchedule } from './types'

const scheduleOf = (page: BellsPage): BellSchedule => ({
  rev: page.settings.rev, timezone: page.timezone, enabled: page.settings.enabled, schoolName: '', window: page.window,
  bells: page.bells.filter((b) => b.enabled), days: page.days, closed: page.closed, sounds: [],
})

export type Today = {
  date: string
  count: number
  /** '9 bells today, next at 10:15 a.m.' or why there are none. */
  line: string
  /** Something can still be turned off: a bell is left to ring today. */
  canSilence: boolean
  /** Today's bells were turned off for today. */
  silenced: boolean
}

export const todayOf = (page: BellsPage, nowMs: number): Today => {
  const now = schoolNow(nowMs, page.timezone)
  const schedule = scheduleOf(page)
  const { bells, reason, title } = bellsForDate(schedule, now.date)
  const next = bells.find((b) => b.timeMin * 60 > now.secOfDay)
  const base = { date: now.date, count: bells.length, canSilence: Boolean(next), silenced: reason === 'silent_day' }
  if (reason === 'paused') return { ...base, line: 'No bells today: all bells are paused.' }
  if (reason === 'silent_day') return { ...base, line: 'No bells today: you turned today’s bells off.' }
  if (reason === 'closed') {
    const outside = page.closed.find((c) => c.date === now.date)?.reason === 'outside_year'
    return { ...base, line: outside ? 'No bells today: it’s outside the school year. Change its dates in School Settings.' : `No bells today: ${title} (school calendar).` }
  }
  if (bells.length === 0) {
    const coming = nextBell(schedule, now)
    return { ...base, line: coming ? sentence(`No bells today. Next one ${whenText(coming.date, coming.bell.timeMin, now.date)}`) : 'No bells today.' }
  }
  const changed = reason === 'day_change' ? ' (changed for today)' : ''
  return { ...base, line: sentence(`${plural(bells.length, 'bell')} today${changed}, ${next ? `next at ${clock(next.timeMin)}` : 'all rung'}`) }
}

export type DeviceTone = 'good' | 'warn' | 'bad' | 'neutral'
export const DEVICE_TONE: Record<BellDeviceState, DeviceTone> = {
  running: 'good', hidden: 'warn', offline: 'bad', stopped: 'bad', sound_blocked: 'bad', waiting: 'neutral',
}

/** What the office must fix before bells ring, in one sentence; null when nothing. */
export const deviceWarning = (page: Pick<BellsPage, 'devices' | 'bells'>): string | null => {
  const paired = page.devices.filter((d) => d.paired)
  if (paired.length === 0) return 'No bell device yet. Bells only ring from a device you set up by your speakers.'
  const bad = paired.filter((d) => DEVICE_TONE[d.health.state] === 'bad')
  if (bad.length === 0 || page.bells.length === 0) return null
  const working = paired.length > bad.length
  const lines = bad.map((d) => sentence(`${d.name}: ${d.health.line.charAt(0).toLowerCase()}${d.health.line.slice(1)}`)).join(' ')
  return working ? lines : `${lines} Bells won’t ring until it’s back.`
}

/** How Ring now went on one device, for the command that was sent. */
export const ringOutcome = (device: BellDevice, commandId: string): { text: string; tone: DeviceTone; done: boolean } => {
  const c = device.command?.id === commandId ? device.command : null
  if (c?.state === 'rang') return { text: `Rang on ${device.name}.`, tone: 'good', done: true }
  if (c?.state === 'failed') return { text: `${device.name} couldn’t ring. Check that its bells are started.`, tone: 'bad', done: true }
  if (c?.state === 'stopped') return { text: `Stopped on ${device.name}.`, tone: 'neutral', done: true }
  if (c?.state === 'expired') return { text: `${device.name} didn’t answer. The bell did not ring, and it won’t ring later.`, tone: 'bad', done: true }
  if (!c) return { text: `${device.name} was sent something else.`, tone: 'neutral', done: true }
  return { text: c.kind === 'stop' ? `Stopping ${device.name}…` : `Ringing ${device.name}…`, tone: 'neutral', done: false }
}

/** 'last rang 8:15 a.m.' or null. */
export const lastRangText = (device: BellDevice, today: string): string | null =>
  device.lastRing ? `last rang ${whenText(device.lastRing.date, device.lastRing.timeMin, today)}` : null

/** 'missed the 10:15 a.m. bell', of today's. */
export const missedText = (device: BellDevice, today: string): string | null => {
  const times = device.missed.filter((m) => m.date === today).map((m) => clock(m.timeMin))
  if (times.length === 0) return null
  return `missed ${times.length === 1 ? `the ${times[0]} bell` : `${times.length} bells today (${times.join(', ')})`}`
}

export const ringForText = (seconds: number | null): string => (seconds === null ? 'whole sound' : `${seconds} seconds`)

/** A sound's length: '3:42', or with tenths ('0:05.2') where the office trims it. */
export const lengthText = (ms: number, tenths = false): string => {
  const step = tenths ? 100 : 1000
  const units = Math.round(Math.max(ms, 0) / step)
  const totalSec = Math.floor((units * step) / 1000)
  const sec = String(totalSec % 60).padStart(2, '0')
  return `${Math.floor(totalSec / 60)}:${sec}${tenths ? `.${units % 10}` : ''}`
}

/** A school sound's length in its list: '3:42', or '0:05 to 3:40 of 3:52' when only part of it plays. */
export const soundLengthText = (s: { durationMs: number | null; startMs: number | null; endMs: number | null }): string | null => {
  if (s.durationMs === null) return null
  const part = soundPart(s.durationMs, s.startMs, s.endMs)
  return part.startMs === 0 && part.endMs === s.durationMs
    ? lengthText(s.durationMs)
    : `${lengthText(part.startMs)} to ${lengthText(part.endMs)} of ${lengthText(s.durationMs)}`
}

/** What the upload and edit windows say about a sound. */
export const SOUND_TEXT = {
  tooBig: 'A sound can be up to 20 MB.',
  limits: 'Upload an mp3 or wav, up to 20 MB and 10 minutes. You choose the part that plays.',
  unplayable: 'This file can’t be played. Choose an mp3 or wav.',
  unloadable: 'This sound couldn’t be loaded, so only its name can be changed. Try again later.',
  howTo: 'Drag either end to skip silence or keep just part of it. “Whole sound” bells play this part, up to 10 minutes.',
} as const

export const tooLongText = (ms: number): string =>
  `This sound is ${lengthText(ms)} long. A sound can be up to ${lengthText(MAX_WHOLE_MS)}: keep a shorter recording.`

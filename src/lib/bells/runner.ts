// src/lib/bells/runner.ts
// The bell screen's brain, the same on the web and in the app. Four times a
// second it looks at the school's clock and rings what is due; every few
// seconds it asks the server for changes and for Ring now.
//
// The rules that keep it honest:
//  - the time is the server's, kept as an offset from the device's clock, so
//    a wrong clock on the tablet doesn't matter and no internet is fine;
//  - a bell is written down as rung before it sounds, so a reload, a crash
//    or a clock put back an hour can't ring it twice;
//  - a bell up to a minute late still rings (the device was asleep); after
//    that it's missed, and the office sees which;
//  - Ring now never rings late: an answer that took over 5 seconds to come
//    has its command thrown away, and the server drops it after 20;
//  - no bell rings or is missed on a clock that hasn't been checked: after
//    opening, and after the device's own clock jumps, it waits for the
//    server's time (or 15 seconds, without internet).

import { addSample, clockOffset, schoolNow, type ClockSample } from './clock'
import { bellsForDate, dueBells, fireKey, nextBell, pruneFired, type DayBells, type NextBell } from './resolve'
import { MAX_WHOLE_MS } from './ring'
import { DEFAULT_SOUND } from './sounds'
import type { BellCommand, BellSchedule, SchoolNow, SyncAnswer } from './types'

/** What the web page or the app lends the runner. */
export type BellPlatform = {
  kind: 'web' | 'ios' | 'android'
  version: string
  now(): number
  /** A clock that never jumps (performance.now), to notice the device's own clock being changed. Optional. */
  monotonic?(): number
  /** Calls `fn` every `ms`, also while the page is hidden if the platform can. */
  every(ms: number, fn: () => void): () => void
  store: { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void }
  /** POST /bells/device/sync. Rejects with a BellDeviceRevoked when the office removed this device. */
  sync(body: object): Promise<SyncAnswer>
  audio: {
    /** Must run inside a tap the first time. False when the device won't let sound play. */
    start(): Promise<boolean>
    /** False when the device has cut the sound off since. */
    ok(): boolean
    /** Fetches the school's own sounds, to be there without internet. */
    prepare(sounds: BellSchedule['sounds']): Promise<void>
    /** Plays over anything already ringing. Returns how long it will ring, or null if it can't. */
    ring(sound: string, ringSeconds: number | null): { totalMs: number } | null
    stopRing(): void
    close(): void
  }
  /** Holds the screen on. False when the device can't. */
  keepAwake(on: boolean): Promise<boolean>
  foreground(): boolean
}

/** The device's token no longer works: the office removed it. */
export class BellDeviceRevoked extends Error {}

export type Ringing = { kind: 'bell' | 'command' | 'test'; label: string; timeMin: number | null }
type Moment = { date: string; timeMin: number }

export type RunnerView = {
  running: boolean
  /** Running, but the device won't play sound until it's tapped. */
  soundBlocked: boolean
  /** The screen is being held on; null before bells start. */
  awake: boolean | null
  revoked: boolean
  /** null until the first try. */
  connected: boolean | null
  /** When the server last answered (school clock), while it isn't answering. */
  offlineSince: number | null
  /** Minutes the device's clock is ahead (+) or behind (−); 0 when it's fine. */
  clockOffMin: number
  schedule: BellSchedule | null
  /** This device's name. */
  name: string
  now: SchoolNow | null
  today: DayBells | null
  next: NextBell | null
  ringing: Ringing | null
  missed: Moment[]
}

export type BellRunner = {
  /** Begins syncing; picks up where it left off if bells were running. */
  open(): void
  close(): void
  /** Call inside a tap. False when the device won't play sound. */
  start(): Promise<boolean>
  stop(): void
  /** After soundBlocked, inside a tap. */
  unblock(): Promise<void>
  test(): void
  silence(): void
  /** Ask the server now, e.g. when the app comes back to the front. */
  refresh(): void
  view(): RunnerView
  subscribe(fn: () => void): () => void
}

const TICK_MS = 250
// Day and night under the 20 seconds a Ring now waits for the device.
const SYNC_MS = { day: 5_000, night: 15_000, stopped: 60_000 }
const DAY_FROM_SEC = 6 * 3600
const DAY_TO_SEC = 18 * 3600
const FULL_EVERY_MS = 15 * 60_000
const SLOW_ANSWER_MS = 5_000
const LONGEST_RING_MS = MAX_WHOLE_MS + 1_000
const MISSED_KEPT = 10
/** How long bells wait for the server's time before trusting the saved one. */
const UNSURE_MS = 15_000
/** A jump in the device's clock bigger than this, between two ticks. */
const CLOCK_JUMP_MS = 2_000

export const BELL_KEYS = {
  schedule: 'sm.bell.schedule',
  fired: 'sm.bell.fired',
  offset: 'sm.bell.offset',
  /** When bells were started (epoch ms), while they are. */
  running: 'sm.bell.running',
  command: 'sm.bell.lastCommand',
  name: 'sm.bell.name',
  lastRing: 'sm.bell.lastRing',
  missed: 'sm.bell.missed',
} as const

/** Removes everything the runner remembers (not the token, which is the platform's). */
export const forgetBells = (store: BellPlatform['store']): void => Object.values(BELL_KEYS).forEach((key) => store.remove(key))

/** Was this device ringing bells when it was last closed? */
export const wasRunning = (store: Pick<BellPlatform['store'], 'get'>): boolean => store.get(BELL_KEYS.running) !== null

export function createBellRunner(p: BellPlatform): BellRunner {
  const read = <T>(key: string, fallback: T): T => {
    try {
      const raw = p.store.get(key)
      return raw === null ? fallback : (JSON.parse(raw) as T)
    } catch {
      return fallback
    }
  }
  const save = (key: string, value: unknown) => {
    try {
      p.store.set(key, JSON.stringify(value))
    } catch {
      // Storage is full or off: the bells still ring.
    }
  }

  let schedule = read<BellSchedule | null>(BELL_KEYS.schedule, null)
  let name = read<string>(BELL_KEYS.name, '')
  let offset = read<number | null>(BELL_KEYS.offset, null)
  let samples: ClockSample[] = []
  let fired = new Set(read<string[]>(BELL_KEYS.fired, []))
  let lastCommand = read<string | null>(BELL_KEYS.command, null)
  let lastRing = read<(Moment & { at: number; lateSec: number }) | null>(BELL_KEYS.lastRing, null)
  let missed = read<Moment[]>(BELL_KEYS.missed, [])

  let running = false
  let startedAt = 0
  let awake: boolean | null = null
  let revoked = false
  let connected: boolean | null = null
  let lastAnswerAt: number | null = null
  let ringing: (Ringing & { until: number }) | null = null
  let result: { id: string; state: 'rang' | 'stopped' | 'failed' } | null = null

  let syncing = false
  let nextSyncAt = 0
  let fullAt = 0
  let stopTicks: (() => void) | null = null
  let warned = false
  /** Since when the clock is unchecked (just opened, or the device's clock jumped); null once the server answered. */
  let unsureSince: number | null = null
  let lastTick: { at: number; mono: number } | null = null

  const serverNow = () => p.now() + (offset ?? 0)
  const clockNow = (): SchoolNow | null => {
    if (!schedule) return null
    try {
      return schoolNow(serverNow(), schedule.timezone)
    } catch {
      return null
    }
  }

  // ── The view ──────────────────────────────────────────────────────────

  const listeners = new Set<() => void>()
  const look = (): RunnerView => {
    const now = clockNow()
    return {
      running,
      soundBlocked: running && !p.audio.ok(),
      awake,
      revoked,
      connected,
      offlineSince: connected === false ? lastAnswerAt : null,
      clockOffMin: offset === null ? 0 : Math.round(-offset / 60_000) || 0,
      schedule,
      name,
      now,
      today: schedule && now ? bellsForDate(schedule, now.date) : null,
      next: schedule && now ? nextBell(schedule, now) : null,
      ringing: ringing && { kind: ringing.kind, label: ringing.label, timeMin: ringing.timeMin },
      missed: now ? missed.filter((m) => m.date === now.date) : [],
    }
  }
  let current = look()
  const emit = () => {
    current = look()
    listeners.forEach((fn) => fn())
  }

  // ── Ringing ───────────────────────────────────────────────────────────

  const ring = (what: Ringing, sound: string, ringSeconds: number | null): boolean => {
    let played: { totalMs: number } | null = null
    try {
      played = p.audio.ok() ? p.audio.ring(sound, ringSeconds) : null
    } catch {
      // The speakers refused: a bell counts as missed, a command as failed.
    }
    if (!played) return false
    ringing = { ...what, until: p.now() + played.totalMs }
    return true
  }

  const silence = () => {
    p.audio.stopRing()
    ringing = null
    emit()
  }

  const miss = (date: string, timeMin: number) => {
    missed = [...missed, { date, timeMin }].slice(-MISSED_KEPT)
    save(BELL_KEYS.missed, missed)
  }

  /** The second of today that bells count from: none rings or is missed before Start bells was pressed. */
  const sinceSec = (now: SchoolNow): number => {
    const started = schoolNow(Math.min(startedAt, serverNow()), schedule!.timezone)
    return started.date === now.date ? started.secOfDay : 0
  }

  const ringDue = (now: SchoolNow) => {
    const due = dueBells(schedule!, now, fired, sinceSec(now))
    if (!due.ring && due.missed.length === 0) return
    for (const bell of [...due.missed, ...(due.ring ? [due.ring] : [])]) fired.add(fireKey(now.date, bell.timeMin))
    fired = new Set(pruneFired(fired, now.date))
    save(BELL_KEYS.fired, [...fired])
    due.missed.forEach((bell) => miss(now.date, bell.timeMin))
    if (!due.ring) return
    const { timeMin, label, sound, ringSeconds } = due.ring
    if (ring({ kind: 'bell', label, timeMin }, sound, ringSeconds)) {
      lastRing = { date: now.date, timeMin, at: serverNow(), lateSec: due.lateSec }
      save(BELL_KEYS.lastRing, lastRing)
    } else {
      miss(now.date, timeMin)
    }
    nextSyncAt = 0 // the office sees it rang
  }

  const obey = (command: BellCommand, tooLate: boolean) => {
    if (command.id === lastCommand) return
    lastCommand = command.id
    save(BELL_KEYS.command, lastCommand)
    if (command.kind === 'stop') {
      silence()
      result = { id: command.id, state: 'stopped' }
    } else {
      const rang = running && !tooLate && ring({ kind: 'command', label: '', timeMin: null }, command.sound ?? DEFAULT_SOUND, command.ringSeconds ?? null)
      result = { id: command.id, state: rang ? 'rang' : 'failed' }
    }
    nextSyncAt = 0 // the office is waiting to hear
  }

  // ── The server ────────────────────────────────────────────────────────

  const takeSchedule = (next: BellSchedule) => {
    // A bell the office adds for a time that has passed is neither due nor missed.
    const now = schoolNow(serverNow(), next.timezone)
    const before = new Set(schedule ? bellsForDate(schedule, now.date).bells.map((b) => b.timeMin) : [])
    const already = bellsForDate(next, now.date).bells.filter((b) => b.timeMin * 60 < now.secOfDay && !before.has(b.timeMin))
    if (already.length > 0) {
      already.forEach((b) => fired.add(fireKey(now.date, b.timeMin)))
      save(BELL_KEYS.fired, [...fired])
    }
    schedule = next
    save(BELL_KEYS.schedule, schedule)
    p.audio.prepare(next.sounds).catch(() => {})
  }

  const status = (now: SchoolNow | null) => {
    const next = schedule && now ? nextBell(schedule, now) : null
    return {
      running,
      audio: running && !p.audio.ok() ? 'blocked' : 'ok',
      foreground: p.foreground(),
      keepAwake: awake === true,
      clockOffsetMs: offset,
      nextBell: next && { date: next.date, timeMin: next.bell.timeMin },
      lastRing,
      missed,
      platform: p.kind,
      version: p.version,
    }
  }

  const pollMs = (now: SchoolNow | null): number => {
    if (!running) return SYNC_MS.stopped
    return !now || (now.secOfDay >= DAY_FROM_SEC && now.secOfDay < DAY_TO_SEC) ? SYNC_MS.day : SYNC_MS.night
  }

  const sync = async () => {
    if (syncing || revoked) return
    syncing = true
    const sentAt = p.now()
    const sending = result
    const full = sentAt >= fullAt || fullAt - sentAt > FULL_EVERY_MS // (or the device's clock was put back)
    nextSyncAt = sentAt + pollMs(clockNow())
    try {
      const answer = await p.sync({ rev: schedule?.rev ?? 0, full, status: status(clockNow()), ...(sending && { result: sending }) })
      if (!stopTicks) return // closed meanwhile (disconnected, say): nothing of it is kept
      const receivedAt = p.now()
      samples = addSample(samples, { sentAt, receivedAt, serverNow: answer.serverNow })
      offset = clockOffset(samples) ?? offset
      save(BELL_KEYS.offset, offset)
      connected = true
      unsureSince = null
      lastAnswerAt = answer.serverNow
      if (result === sending) result = null
      if (answer.name !== name) {
        name = answer.name
        save(BELL_KEYS.name, name)
      }
      if (full && answer.schedule) fullAt = receivedAt + FULL_EVERY_MS
      if (answer.schedule) takeSchedule(answer.schedule)
      if (answer.command) obey(answer.command, receivedAt - sentAt > SLOW_ANSWER_MS)
    } catch (err) {
      if (err instanceof BellDeviceRevoked) {
        halt()
        forgetBells(p.store)
        schedule = null
        revoked = true
      }
      connected = false
    } finally {
      syncing = false
      emit()
    }
  }

  // ── The clock ─────────────────────────────────────────────────────────

  let shownSec = -1
  /** Was the device's clock changed since the last tick? */
  const clockJumped = (at: number): boolean => {
    const mono = p.monotonic?.()
    if (mono === undefined) return false
    const last = lastTick
    lastTick = { at, mono }
    return last !== null && Math.abs(at - last.at - (mono - last.mono)) > CLOCK_JUMP_MS
  }

  const tick = () => {
    const at = p.now()
    if (clockJumped(at)) {
      unsureSince = at
      nextSyncAt = 0
    }
    // No answer in time (no internet): the saved time will do.
    if (unsureSince !== null && (at - unsureSince >= UNSURE_MS || at < unsureSince)) unsureSince = null
    const now = clockNow()
    const wasRinging = ringing
    try {
      if (ringing && (at >= ringing.until || ringing.until - at > LONGEST_RING_MS)) ringing = null
      if (running && now && unsureSince === null) ringDue(now)
    } catch (err) {
      // One bad tick must not stop the next.
      if (!warned) console.error('Bells: a tick failed', err)
      warned = true
    }
    if (at >= nextSyncAt || nextSyncAt - at > SYNC_MS.stopped) void sync() // (the device's clock was put back)
    if (wasRinging !== ringing || now?.secOfDay !== shownSec || (running && !p.audio.ok()) !== current.soundBlocked) {
      shownSec = now?.secOfDay ?? -1
      emit()
    }
  }

  const begin = (at: number) => {
    running = true
    startedAt = at
    save(BELL_KEYS.running, startedAt)
    nextSyncAt = 0
    if (schedule) p.audio.prepare(schedule.sounds).catch(() => {})
    p.keepAwake(true).then(
      (held) => { awake = held; emit() },
      () => { awake = false; emit() },
    )
    emit()
  }

  const halt = () => {
    running = false
    ringing = null
    awake = null
    p.store.remove(BELL_KEYS.running)
    p.audio.close()
    p.keepAwake(false).catch(() => {})
  }

  return {
    open() {
      if (stopTicks) return
      unsureSince = p.now()
      lastTick = null
      stopTicks = p.every(TICK_MS, tick)
      const since = read<number | null>(BELL_KEYS.running, null)
      if (since !== null) {
        // It was ringing when it closed. If the device won't let sound play
        // without a tap, the screen asks for one and reports itself stopped.
        const opened = stopTicks
        p.audio.start().then(
          (ok) => {
            if (!stopTicks) p.audio.close() // closed meanwhile: let go of the speakers
            if (stopTicks !== opened || running) return // closed, or started by hand, meanwhile
            if (ok) begin(since)
            else p.audio.close()
          },
          () => {},
        )
      }
      void sync()
    },
    close() {
      stopTicks?.()
      stopTicks = null
      p.audio.close()
      p.keepAwake(false).catch(() => {})
      running = false
    },
    async start() {
      const ok = await p.audio.start()
      if (!stopTicks) {
        p.audio.close() // closed meanwhile
        return false
      }
      if (ok && !running) begin(serverNow())
      return ok
    },
    stop() {
      halt()
      nextSyncAt = 0
      emit()
    },
    async unblock() {
      await p.audio.start()
      emit()
    },
    test() {
      const bell = current.next?.bell
      ring({ kind: 'test', label: '', timeMin: null }, bell?.sound ?? DEFAULT_SOUND, bell?.ringSeconds ?? null)
      emit()
    },
    silence,
    refresh() {
      nextSyncAt = 0
      tick()
    },
    view: () => current,
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
}

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BELL_KEYS, BellDeviceRevoked, createBellRunner, wasRunning, type BellPlatform, type BellRunner } from './runner'
import type { BellSchedule, SyncAnswer } from './types'

const MONDAY = '2026-12-14'
const time = (hhmmss: string, date = MONDAY) => Date.parse(`${date}T${hhmmss}-05:00`)
const bell = (timeMin: number, label = '') => ({ id: `b${timeMin}`, timeMin, days: [1, 2, 3, 4, 5], label, sound: 'builtin:bell', ringSeconds: 5 })
const schedule = (rev: number, ...times: number[]): BellSchedule => ({
  rev, timezone: 'America/Toronto', enabled: true, schoolName: 'Test School', window: { from: MONDAY, to: '2026-12-27' },
  bells: times.map((t) => bell(t, t === 615 ? 'Recess' : '')), days: [], closed: [], sounds: [],
})

/** A device whose clock, server and speakers the test controls. */
function device({ mono = false } = {}) {
  const d = {
    now: time('10:00:00'),
    /** A clock that never jumps; it moves only as time passes in `until`. */
    mono: 0,
    /** The speakers throw instead of playing. */
    broken: false,
    /** While set, the server's answers wait for it. */
    gate: null as Promise<void> | null,
    /** Server clock minus device clock. */
    ahead: 0,
    trip: 40,
    online: true,
    revoked: false,
    speakers: true,
    foreground: true,
    store: new Map<string, string>(),
    plan: schedule(1, 495, 615, 930),
    command: null as SyncAnswer['command'],
    rings: [] as { sound: string; at: number }[],
    /** How long the speakers say each ring lasts. */
    ringMs: 5000,
    stops: 0,
    asked: [] as Record<string, unknown>[],
    /** What was saved as rung when each bell sounded. */
    savedAtRing: [] as string[],
    tick: () => {},
  }
  const platform: BellPlatform = {
    kind: 'android', version: 't', now: () => d.now,
    ...(mono && { monotonic: () => d.mono }),
    every: (_ms, fn) => { d.tick = fn; return () => { d.tick = () => {} } },
    store: { get: (k) => d.store.get(k) ?? null, set: (k, v) => { d.store.set(k, v) }, remove: (k) => { d.store.delete(k) } },
    sync: async (body) => {
      d.asked.push(body as Record<string, unknown>)
      if (d.gate) await d.gate
      if (d.revoked) throw new BellDeviceRevoked()
      if (!d.online) throw new Error('offline')
      const { rev, full } = body as { rev: number; full: boolean }
      const serverNow = d.now + d.trip / 2 + d.ahead
      d.now += d.trip
      return { serverNow, rev: d.plan.rev, name: 'Office tablet', command: d.command, ...((full || rev !== d.plan.rev) && { schedule: d.plan }) }
    },
    audio: {
      start: async () => d.speakers, ok: () => d.speakers, prepare: async () => {},
      ring: (sound) => {
        if (d.broken) throw new Error('No audio output')
        d.rings.push({ sound, at: d.now })
        d.savedAtRing.push(d.store.get(BELL_KEYS.fired) ?? '')
        return { totalMs: d.ringMs }
      },
      stopRing: () => { d.stops += 1 }, close: () => {},
    },
    keepAwake: async (on) => on,
    foreground: () => d.foreground,
  }
  return { d, make: () => createBellRunner(platform) }
}

const settle = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve() }

describe('the bell runner', () => {
  let d: ReturnType<typeof device>['d']
  let make: () => BellRunner
  let runner: BellRunner

  beforeEach(() => {
    ({ d, make } = device())
    runner = make()
  })

  /** Moves the clock on to `to`, ticking as a device would. */
  const until = async (to: number, step = 250) => {
    while (d.now < to) {
      const next = Math.min(to, d.now + step)
      d.mono += next - d.now
      d.now = next
      d.tick()
      await settle()
    }
  }
  const begin = async () => {
    runner.open()
    await settle()
    await runner.start()
    await settle()
  }
  const last = () => d.asked[d.asked.length - 1] as { status: Record<string, unknown>; result?: unknown; rev: number; full: boolean }

  it('gets the bells, rings each on the minute, once, and tells the office', async () => {
    await begin()
    expect(runner.view()).toMatchObject({ running: true, connected: true, name: 'Office tablet', awake: true, next: { date: MONDAY, bell: { timeMin: 615 } } })
    await until(time('10:14:58'))
    expect(d.rings).toEqual([])
    await until(time('10:15:02'))
    expect(d.rings).toHaveLength(1)
    expect(d.rings[0].at - time('10:15:00')).toBeLessThan(300)
    expect(runner.view().ringing).toEqual({ kind: 'bell', label: 'Recess', timeMin: 615 })
    await until(time('10:15:40'))
    expect(runner.view().ringing).toBeNull()
    expect(d.rings).toHaveLength(1)
    expect(last().status).toMatchObject({ running: true, audio: 'ok', lastRing: { date: MONDAY, timeMin: 615, lateSec: 0 }, nextBell: { timeMin: 930 } })
  })

  it('shows a whole sound as ringing until it ends, minutes later', async () => {
    d.ringMs = 240_000
    await begin()
    await until(time('10:15:01'))
    await until(time('10:18:30'), 1000)
    expect(runner.view().ringing).toEqual({ kind: 'bell', label: 'Recess', timeMin: 615 })
    await until(time('10:19:01'), 1000)
    expect(runner.view().ringing).toBeNull()
  })

  it('writes a bell down before it sounds, so a reload cannot ring it twice', async () => {
    await begin()
    await until(time('10:15:01'))
    expect(d.savedAtRing[0]).toContain(`${MONDAY}|615`)
    runner.close()
    runner = make()
    runner.open()
    await settle()
    await until(time('10:15:20'))
    expect(runner.view().running).toBe(true)
    expect(d.rings).toHaveLength(1)
  })

  it('does not ring until Start bells, and never rings what came before it', async () => {
    runner.open()
    await settle()
    await until(time('10:20:00'), 1000)
    expect(d.rings).toEqual([])
    await runner.start()
    await until(time('10:20:30'))
    expect(d.rings).toEqual([])
    expect(runner.view().missed).toEqual([])
  })

  it('keeps ringing with no internet, from the saved list, even after a restart', async () => {
    await begin()
    d.online = false
    await until(time('10:01:00'))
    expect(runner.view()).toMatchObject({ connected: false, running: true })
    runner.close()
    runner = make()
    runner.open()
    await settle()
    await until(time('10:15:01'), 1000)
    expect(d.rings).toHaveLength(1)
  })

  it("rings by the server's clock when the device's is wrong", async () => {
    d.ahead = -7 * 60_000 // the tablet is seven minutes fast
    d.now = time('10:20:00')
    await begin()
    expect(runner.view().clockOffMin).toBe(7)
    await until(time('10:21:55'), 1000)
    expect(d.rings).toEqual([])
    await until(time('10:22:02'))
    expect(d.rings).toHaveLength(1)
  })

  it('rings a little late after a nap, and reports what it slept through', async () => {
    d.plan = schedule(1, 615, 660)
    await begin()
    d.now = time('10:15:40') // asleep until now
    d.tick()
    await settle()
    expect(d.rings).toHaveLength(1)
    d.now = time('11:30:00')
    d.tick()
    await settle()
    expect(d.rings).toHaveLength(1)
    expect(runner.view().missed).toEqual([{ date: MONDAY, timeMin: 660 }])
    await until(time('11:30:10'))
    expect(last().status).toMatchObject({ missed: [{ date: MONDAY, timeMin: 660 }] })
  })

  it('picks up a change within seconds', async () => {
    await begin()
    await until(time('10:14:40'), 1000)
    d.plan = schedule(2, 495, 616, 930)
    await until(time('10:15:30'))
    expect(d.rings).toEqual([])
    await until(time('10:16:01'))
    expect(d.rings).toHaveLength(1)
  })

  it('neither rings nor misses a bell added for a time that has passed', async () => {
    await begin()
    d.plan = schedule(2, 540, 599, 615)
    await until(time('10:00:30'))
    expect(d.rings).toEqual([])
    expect(runner.view().missed).toEqual([])
  })

  it('asks every 5 seconds by day, 15 by night (inside the 20 a Ring now waits), 60 when stopped', async () => {
    await begin()
    const count = async (from: string, ms: number) => {
      d.now = time(from)
      d.tick()
      await settle()
      const before = d.asked.length
      await until(time(from) + ms)
      return d.asked.length - before
    }
    expect(await count('11:00:00', 60_000)).toBeGreaterThanOrEqual(11)
    expect(await count('20:00:00', 60_000)).toBeLessThanOrEqual(4)
    expect(await count('20:10:00', 60_000)).toBeGreaterThanOrEqual(3)
    runner.stop()
    await settle()
    expect(await count('20:30:00', 120_000)).toBeLessThanOrEqual(2)
  })

  describe('Ring now', () => {
    const order = { id: 'c1', kind: 'ring' as const, sound: 'builtin:chime', ringSeconds: 5 }
    it('rings once and says so', async () => {
      await begin()
      d.command = order
      await until(time('10:00:20'))
      expect(d.rings.map((r) => r.sound)).toEqual(['builtin:chime'])
      expect(d.asked.some((b) => JSON.stringify(b.result) === '{"id":"c1","state":"rang"}')).toBe(true)
    })
    it('keeps saying so until the server hears', async () => {
      await begin()
      d.command = order
      await until(time('10:00:06'), 1000)
      d.online = false
      await until(time('10:00:20'))
      d.command = null
      d.online = true
      const before = d.asked.length
      await until(time('10:00:40'))
      const heard = d.asked.slice(before).filter((b) => b.result)
      expect(heard.length).toBeLessThanOrEqual(1)
      expect(d.rings).toHaveLength(1)
    })
    it('never rings from a slow answer, or when bells are stopped', async () => {
      await begin()
      d.trip = 9000
      d.command = order
      await until(time('10:00:30'))
      expect(d.rings).toEqual([])
      expect(d.asked.some((b) => JSON.stringify(b.result) === '{"id":"c1","state":"failed"}')).toBe(true)
      d.trip = 40
      runner.stop()
      d.command = { ...order, id: 'c2' }
      await until(time('10:02:00'), 1000)
      expect(d.rings).toEqual([])
    })
    it('is cut short by Stop', async () => {
      await begin()
      d.command = order
      await until(time('10:00:06'))
      d.command = { id: 'c2', kind: 'stop' }
      await until(time('10:00:14'))
      expect(d.stops).toBe(1)
      expect(runner.view().ringing).toBeNull()
    })
  })

  it('says when the device blocks its sound, and counts the bell as missed', async () => {
    await begin()
    d.speakers = false
    await until(time('10:14:00'), 1000)
    expect(runner.view().soundBlocked).toBe(true)
    expect(last().status).toMatchObject({ running: true, audio: 'blocked' })
    await until(time('10:15:02'))
    expect(d.rings).toEqual([])
    expect(runner.view().missed).toEqual([{ date: MONDAY, timeMin: 615 }])
  })

  it('counts a bell the speakers refused as missed', async () => {
    await begin()
    d.broken = true
    await until(time('10:15:02'))
    expect(runner.view().missed).toEqual([{ date: MONDAY, timeMin: 615 }])
    expect(runner.view().ringing).toBeNull()
  })

  it("waits for the server's time when the device's clock jumps, rather than lose bells", async () => {
    ;({ d, make } = device({ mono: true }))
    d.ahead = 10 * 60_000 // the tablet is ten minutes slow
    d.now = time('10:04:00')
    runner = make()
    await begin()
    expect(runner.view().next?.bell.timeMin).toBe(615)
    await until(d.now + 1000)
    // The tablet sets its clock right, all at once: for a moment the saved offset puts it at 10:24.
    d.now += 10 * 60_000
    d.ahead = 0
    await until(d.now + 250)
    expect(runner.view().missed).toEqual([])
    await until(time('10:15:02'))
    expect(d.rings).toHaveLength(1)
    expect(runner.view().missed).toEqual([])
  })

  it('after opening, rings only on a checked clock, or on the saved one after 15 seconds without internet', async () => {
    await begin()
    runner.close()
    d.online = false
    d.now = time('10:14:55')
    runner = make()
    runner.open()
    await settle()
    await until(time('10:15:05'))
    expect(d.rings).toEqual([])
    await until(time('10:15:12'))
    expect(d.rings).toHaveLength(1)
  })

  it('keeps nothing from an answer that arrives after it was closed', async () => {
    await begin()
    await until(time('10:00:06'))
    d.plan = schedule(2, 495, 616)
    let answer = () => {}
    d.gate = new Promise<void>((resolve) => (answer = resolve))
    runner.refresh() // asks; the answer is held back
    runner.close()
    d.store.clear() // the screen forgets the device
    answer()
    await settle()
    expect([...d.store.keys()]).toEqual([])
  })

  it('cannot start, or start again by itself, where sound needs a tap', async () => {
    d.speakers = false
    runner.open()
    await settle()
    expect(await runner.start()).toBe(false)
    expect(runner.view().running).toBe(false)
    d.store.set(BELL_KEYS.running, '1')
    runner.close()
    runner = make()
    runner.open()
    await settle()
    expect(runner.view().running).toBe(false)
  })

  it('stays stopped once stopped', async () => {
    await begin()
    expect(wasRunning({ get: (k) => d.store.get(k) ?? null })).toBe(true)
    runner.stop()
    expect(wasRunning({ get: (k) => d.store.get(k) ?? null })).toBe(false)
    await until(time('10:15:05'), 1000)
    expect(d.rings).toEqual([])
  })

  it('forgets everything when the office removes it', async () => {
    await begin()
    d.revoked = true
    await until(time('10:00:10'))
    expect(runner.view()).toMatchObject({ revoked: true, running: false, schedule: null })
    expect([...d.store.keys()]).toEqual([])
    const asked = d.asked.length
    await until(time('10:15:05'), 1000)
    expect(d.asked).toHaveLength(asked)
    expect(d.rings).toEqual([])
  })

  it('tells the screen about every second, and no more', async () => {
    await begin()
    const heard = vi.fn()
    const off = runner.subscribe(heard)
    await until(d.now + 4000)
    expect(heard.mock.calls.length).toBeGreaterThanOrEqual(4)
    expect(heard.mock.calls.length).toBeLessThanOrEqual(8)
    off()
    const view = runner.view()
    expect(runner.view()).toBe(view)
  })
})

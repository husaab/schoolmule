import { describe, expect, it } from 'vitest'
import { deviceWarning, lastRangText, missedText, ringOutcome, todayOf } from './page'
import type { BellDevice, BellsPage } from '@/services/types/bells'

const MONDAY = '2026-12-14'
const at = (time: string) => Date.parse(`${MONDAY}T${time}-05:00`)
const device = (extra: Partial<BellDevice> = {}): BellDevice => ({
  id: 'd1', name: 'Office tablet', platform: 'android', paired: true, codeWaiting: false, lastSeenAt: null,
  health: { state: 'running', line: 'Running, next bell 10:15 a.m.' }, lastRing: null, missed: [], command: null, ...extra,
})
const page = (extra: Partial<BellsPage> = {}): BellsPage => ({
  serverNow: 0, timezone: 'America/Toronto', today: MONDAY, window: { from: MONDAY, to: '2026-12-27' }, settings: { enabled: true, rev: 1 },
  bells: [495, 615].map((timeMin) => ({ id: `b${timeMin}`, timeMin, days: [1], label: '', sound: 'builtin:bell', ringSeconds: 5, enabled: true, fromTimetable: false })),
  days: [], closed: [], sounds: [], timetable: null, devices: [device()], ...extra,
})

describe('todayOf', () => {
  it('counts the bells and names the next', () => {
    expect(todayOf(page(), at('09:00:00'))).toEqual({ date: MONDAY, count: 2, line: '2 bells today, next at 10:15 a.m.', canSilence: true, silenced: false })
    expect(todayOf(page(), at('11:00:00'))).toMatchObject({ line: '2 bells today, all rung.', canSilence: false })
  })
  it('leaves out bells that are off', () => {
    expect(todayOf(page({ bells: page().bells.map((b) => ({ ...b, enabled: b.timeMin === 615 })) }), at('09:00:00')).count).toBe(1)
  })
  it('says why there are none', () => {
    const line = (extra: Partial<BellsPage>) => todayOf(page(extra), at('09:00:00')).line
    expect(line({ settings: { enabled: false, rev: 1 } })).toContain('paused')
    expect(line({ days: [{ date: MONDAY, silent: true, bells: [], note: null }] })).toContain('turned today’s bells off')
    expect(line({ closed: [{ date: MONDAY, reason: 'calendar', title: 'Winter break' }] })).toBe('No bells today: Winter break (school calendar).')
    expect(line({ closed: [{ date: MONDAY, reason: 'outside_year', title: 'x' }] })).toContain('School Settings')
    expect(line({ bells: page().bells.map((b) => ({ ...b, days: [2] })) })).toBe('No bells today. Next one tomorrow 8:15 a.m.')
    expect(line({ days: [{ date: MONDAY, silent: false, bells: [{ timeMin: 720, label: '', sound: 'builtin:bell', ringSeconds: null }], note: null }] }))
      .toBe('1 bell today (changed for today), next at 12:00 p.m.')
  })
})

describe('deviceWarning', () => {
  const offline = device({ health: { state: 'offline', line: 'Offline since 9:42 a.m.' } })
  it('is quiet when all is well, and for a window behind another', () => {
    expect(deviceWarning(page())).toBeNull()
    expect(deviceWarning(page({ devices: [device({ health: { state: 'hidden', line: 'x' } })] }))).toBeNull()
  })
  it('says what to fix', () => {
    expect(deviceWarning(page({ devices: [] }))).toContain('No bell device yet')
    expect(deviceWarning(page({ devices: [offline] }))).toBe('Office tablet: offline since 9:42 a.m. Bells won’t ring until it’s back.')
    expect(deviceWarning(page({ devices: [offline, device({ id: 'd2' })] }))).toBe('Office tablet: offline since 9:42 a.m.')
  })
})

describe('ringOutcome', () => {
  const after = (state: NonNullable<BellDevice['command']>['state']) => ringOutcome(device({ command: { id: 'c1', kind: 'ring', state } }), 'c1')
  it('follows the bell until it is settled', () => {
    expect(after('pending')).toMatchObject({ text: 'Ringing Office tablet…', done: false })
    expect(after('rang')).toEqual({ text: 'Rang on Office tablet.', tone: 'good', done: true })
    expect(after('expired').text).toContain('did not ring')
    expect(after('failed').done).toBe(true)
    expect(ringOutcome(device(), 'c1').done).toBe(true)
  })
})

describe('a device’s last bells', () => {
  it('says when it rang and what it missed today', () => {
    const d = device({ lastRing: { date: MONDAY, timeMin: 495, at: null, lateSec: 0 }, missed: [{ date: MONDAY, timeMin: 615 }, { date: '2026-12-11', timeMin: 495 }] })
    expect(lastRangText(d, MONDAY)).toBe('last rang 8:15 a.m.')
    expect(missedText(d, MONDAY)).toBe('missed the 10:15 a.m. bell')
    expect(missedText(device(), MONDAY)).toBeNull()
  })
})

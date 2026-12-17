import { describe, expect, it } from 'vitest'
import { addDays, addSample, clockOffset, isoDayOf, schoolNow } from './clock'
import { bellsForDate, dueBells, fireKey, nextBell, pruneFired } from './resolve'
import { movePart, partToSave, ringPlan, soundPart } from './ring'
import { clock, daysText, fromInputTime, quietReason, schoolTime, shortDate, toInputTime, whenText } from './format'
import { soundName } from './sounds'
import type { BellSchedule, WeekBell } from './types'

const ZONE = 'America/Toronto'
const bell = (timeMin: number, extra: Partial<WeekBell> = {}): WeekBell => ({
  id: `b${timeMin}`, timeMin, days: [1, 2, 3, 4, 5], label: '', sound: 'builtin:bell', ringSeconds: 5, ...extra,
})
const schedule = (extra: Partial<BellSchedule> = {}): BellSchedule => ({
  rev: 1, timezone: ZONE, enabled: true, schoolName: 'Test School', window: { from: '2026-12-14', to: '2026-12-27' },
  bells: [bell(930), bell(615, { label: 'Recess' }), bell(495)], days: [], closed: [], sounds: [], ...extra,
})
const at = (iso: string) => schoolNow(Date.parse(iso), ZONE)
const MONDAY = '2026-12-14'

describe('the school clock', () => {
  it('is the same wherever the device thinks it is', () => {
    expect(at('2026-12-14T15:15:05Z')).toEqual({ date: MONDAY, isoDay: 1, secOfDay: 36905 })
    expect(at('2027-06-14T14:15:00Z')).toEqual({ date: '2027-06-14', isoDay: 1, secOfDay: 36900 })
    expect(at('2026-12-14T05:00:00Z')).toEqual({ date: MONDAY, isoDay: 1, secOfDay: 0 })
    expect(at('2026-12-14T04:59:59Z')).toEqual({ date: '2026-12-13', isoDay: 7, secOfDay: 86399 })
    expect(schoolNow(Date.parse('2026-12-14T15:15:05Z'), 'America/Vancouver').secOfDay).toBe(7 * 3600 + 905)
  })
  it('counts days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(isoDayOf('2026-12-13')).toBe(7)
  })
})

describe('the offset from the server', () => {
  const sample = (sentAt: number, trip: number, ahead: number) => ({ sentAt, receivedAt: sentAt + trip, serverNow: sentAt + trip / 2 + ahead })
  it('trusts the quickest answer', () => {
    const samples = [sample(0, 900, 4100), sample(5000, 60, 4000), sample(9000, 1500, 4600)].reduce(addSample, [])
    expect(clockOffset(samples)).toBe(4000)
    expect(clockOffset([])).toBeNull()
  })
  it('leaves out an answer too slow to trust', () => {
    expect(addSample([], sample(0, 2500, 9000))).toEqual([])
  })
  it("starts over when the device's clock is changed", () => {
    const before = [sample(0, 60, 0), sample(5000, 60, 10)].reduce(addSample, [])
    expect(clockOffset(addSample(before, sample(10_000, 400, 420_000)))).toBe(420_000)
  })
})

describe('bellsForDate', () => {
  const times = (s: BellSchedule, date = MONDAY) => bellsForDate(s, date).bells.map((b) => b.timeMin)
  it("rings the weekday's bells in order, one to a minute", () => {
    expect(times(schedule())).toEqual([495, 615, 930])
    expect(times(schedule(), '2026-12-13')).toEqual([])
    const twice = schedule({ bells: [bell(495, { label: 'B' }), bell(495, { label: 'A' })] })
    expect(bellsForDate(twice, MONDAY).bells.map((b) => b.label)).toEqual(['A'])
  })
  it('is quiet when paused, closed or turned off for the day', () => {
    expect(bellsForDate(schedule({ enabled: false }), MONDAY).reason).toBe('paused')
    expect(bellsForDate(schedule({ days: [{ date: MONDAY, silent: true, bells: [] }] }), MONDAY)).toEqual({ bells: [], reason: 'silent_day' })
    const closed = schedule({ closed: [{ date: MONDAY, reason: 'calendar', title: 'Winter break' }] })
    expect(bellsForDate(closed, MONDAY)).toEqual({ bells: [], reason: 'closed', title: 'Winter break' })
  })
  it("uses a day's own list, even on a closed day", () => {
    const s = schedule({ days: [{ date: MONDAY, silent: false, bells: [bell(720)] }], closed: [{ date: MONDAY, reason: 'calendar', title: 'PA day' }] })
    expect(times(s)).toEqual([720])
  })
})

describe('dueBells', () => {
  const due = (time: string, { fired = [] as string[], since = 0, s = schedule(), date = MONDAY } = {}) =>
    dueBells(s, at(`${date}T${time}-05:00`), new Set(fired), since)
  const past = [fireKey(MONDAY, 495)]

  it('rings on the minute, not a second before', () => {
    expect(due('10:14:59', { fired: past }).ring).toBeNull()
    expect(due('10:15:00', { fired: past })).toMatchObject({ ring: { timeMin: 615, label: 'Recess' }, lateSec: 0, missed: [] })
  })
  it('rings once', () => {
    expect(due('10:15:01', { fired: [...past, fireKey(MONDAY, 615)] })).toEqual({ ring: null, lateSec: 0, missed: [] })
  })
  it('rings up to a minute late; after that it is missed', () => {
    expect(due('10:15:40', { fired: past })).toMatchObject({ ring: { timeMin: 615 }, lateSec: 40 })
    expect(due('10:16:00', { fired: past }).ring).not.toBeNull()
    expect(due('10:17:00', { fired: past })).toMatchObject({ ring: null, missed: [{ timeMin: 615 }] })
  })
  it('forgets bells from before Start bells was pressed', () => {
    expect(due('10:20:00', { since: 10 * 3600 + 20 * 60 })).toEqual({ ring: null, lateSec: 0, missed: [] })
  })
  it('rings the newest of two that are due', () => {
    const s = schedule({ bells: [bell(615), bell(616)] })
    expect(due('10:16:10', { s })).toMatchObject({ ring: { timeMin: 616 }, missed: [{ timeMin: 615 }] })
  })
  it('skips a minute the spring clock change removes, and rings once in the one autumn repeats', () => {
    const s = schedule({ bells: [bell(90, { days: [7] }), bell(150, { days: [7] })] })
    // March 14, 2027: 1:59:59 EST is followed by 3:00:00 EDT.
    expect(dueBells(s, at('2027-03-14T07:00:00Z'), new Set([fireKey('2027-03-14', 90)]), 0)).toMatchObject({ ring: null, missed: [{ timeMin: 150 }] })
    // November 7, 2027: 1:30 comes twice.
    expect(dueBells(s, at('2027-11-07T05:30:00Z'), new Set(), 0).ring?.timeMin).toBe(90)
    expect(dueBells(s, at('2027-11-07T06:30:00Z'), new Set([fireKey('2027-11-07', 90)]), 0).ring).toBeNull()
  })
})

describe('nextBell', () => {
  const next = (time: string, s = schedule(), date = MONDAY) => {
    const n = nextBell(s, at(`${date}T${time}-05:00`))
    return n && [n.date, n.bell.timeMin]
  }
  it('is today, then the next day with bells', () => {
    expect(next('09:00:00')).toEqual([MONDAY, 615])
    expect(next('15:30:00')).toEqual(['2026-12-15', 495])
    expect(next('16:00:00', schedule(), '2026-12-18')).toEqual(['2026-12-21', 495])
  })
  it('looks past closed days, and gives up when there is nothing', () => {
    const closed = ['2026-12-15', '2026-12-16'].map((date) => ({ date, reason: 'calendar' as const, title: 'Break' }))
    expect(next('16:00:00', schedule({ closed }))).toEqual(['2026-12-17', 495])
    expect(next('16:00:00', schedule({ bells: [] }))).toBeNull()
    expect(next('16:00:00', schedule({ enabled: false }))).toBeNull()
  })
})

describe('pruneFired', () => {
  it('keeps today and yesterday', () => {
    expect(pruneFired(['2026-12-12|495', '2026-12-13|495', '2026-12-14|495'], MONDAY)).toEqual(['2026-12-13|495', '2026-12-14|495'])
  })
})

describe('ringPlan', () => {
  it('plays the whole sound, loops or cuts', () => {
    expect(ringPlan(4000, null)).toEqual({ loop: false, totalMs: 4000 })
    expect(ringPlan(240_000, null)).toEqual({ loop: false, totalMs: 240_000 })
    expect(ringPlan(900_000, null)).toEqual({ loop: false, totalMs: 600_000 })
    expect(ringPlan(4000, 10)).toEqual({ loop: true, totalMs: 10_000 })
    expect(ringPlan(4000, 4)).toEqual({ loop: false, totalMs: 4000 })
    expect(ringPlan(30_000, 5)).toEqual({ loop: false, totalMs: 5000 })
  })
})

describe('soundPart', () => {
  it('plays the part the office kept, inside the file', () => {
    expect(soundPart(240_000)).toEqual({ startMs: 0, endMs: 240_000 })
    expect(soundPart(240_000, 5_000, 230_000)).toEqual({ startMs: 5_000, endMs: 230_000 })
    expect(soundPart(240_000, 5_000, null)).toEqual({ startMs: 5_000, endMs: 240_000 })
    // Measured a little longer by another device than this one.
    expect(soundPart(240_000, 5_000, 241_000)).toEqual({ startMs: 5_000, endMs: 240_000 })
    expect(soundPart(240_000, -10, undefined)).toEqual({ startMs: 0, endMs: 240_000 })
  })

  it('plays the whole file when the part is too short to hear', () => {
    expect(soundPart(4_000, 3_800, null)).toEqual({ startMs: 0, endMs: 4_000 })
    expect(soundPart(4_000, 9_000, 12_000)).toEqual({ startMs: 0, endMs: 4_000 })
  })
})

describe('words', () => {
  it('writes times and days the way the office reads them', () => {
    expect([0, 495, 720, 930].map(clock)).toEqual(['12:00 a.m.', '8:15 a.m.', '12:00 p.m.', '3:30 p.m.'])
    expect(daysText([5, 1, 2, 3, 4])).toBe('Monday to Friday')
    expect(daysText([1, 3])).toBe('Monday and Wednesday')
    expect(daysText([1, 2, 5])).toBe('Monday, Tuesday and Friday')
    expect(daysText([1, 2, 3, 4, 5, 6, 7])).toBe('Every day')
    expect(shortDate(MONDAY)).toBe('Mon, Dec 14')
    expect(schoolTime(Date.parse('2026-12-14T14:42:30Z'), ZONE)).toBe('9:42 a.m.')
  })
  it('reads a time input', () => {
    expect(fromInputTime('08:15')).toBe(495)
    expect(fromInputTime('8:15:00')).toBe(495)
    expect([fromInputTime(''), fromInputTime('24:00'), fromInputTime('10:75')]).toEqual([null, null, null])
    expect(toInputTime(495)).toBe('08:15')
  })
  it('says when, and why not', () => {
    expect(whenText(MONDAY, 495, MONDAY)).toBe('8:15 a.m.')
    expect(whenText('2026-12-15', 495, MONDAY)).toBe('tomorrow 8:15 a.m.')
    expect(whenText('2026-12-18', 495, MONDAY)).toBe('Friday 8:15 a.m.')
    expect(whenText('2027-01-04', 495, MONDAY)).toBe('Mon, Jan 4, 8:15 a.m.')
    expect(quietReason('closed', 'Winter break')).toBe('Winter break')
    expect(quietReason('normal')).toBeNull()
  })
  it('names a sound', () => {
    expect(soundName('builtin:chime', [])).toBe('Three-note chime')
    expect(soundName('x', [{ id: 'x', name: 'Nasheed' }])).toBe('Nasheed')
    expect(soundName('gone', [])).toBe('Removed sound')
  })
})

describe('movePart', () => {
  const part = { startMs: 10_000, endMs: 60_000 }
  it('puts an end on a tenth of a second, inside the file', () => {
    expect(movePart(part, 240_000, 'start', 25_049)).toEqual({ startMs: 25_000, endMs: 60_000 })
    expect(movePart(part, 240_000, 'start', -300)).toEqual({ startMs: 0, endMs: 60_000 })
    expect(movePart(part, 240_000, 'end', 250_000)).toEqual({ startMs: 10_000, endMs: 240_000 })
  })
  it('keeps half a second between the two ends', () => {
    expect(movePart(part, 240_000, 'start', 70_000)).toEqual({ startMs: 59_500, endMs: 60_000 })
    expect(movePart(part, 240_000, 'end', 0)).toEqual({ startMs: 10_000, endMs: 10_500 })
  })
  it('leaves a sound shorter than half a second alone', () => {
    expect(movePart({ startMs: 0, endMs: 300 }, 300, 'end', 100)).toEqual({ startMs: 0, endMs: 300 })
  })
})

describe('partToSave', () => {
  it('stores null where the part reaches the file’s own start or end', () => {
    expect(partToSave({ startMs: 0, endMs: 240_000 }, 240_000)).toEqual({ startMs: null, endMs: null })
    expect(partToSave({ startMs: 25_000, endMs: 240_000 }, 240_000)).toEqual({ startMs: 25_000, endMs: null })
    expect(partToSave({ startMs: 0, endMs: 227_900 }, 240_000)).toEqual({ startMs: null, endMs: 227_900 })
  })
})

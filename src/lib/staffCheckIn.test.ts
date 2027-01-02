import { describe, expect, it } from 'vitest'
import {
  boardCounts,
  boardFlags,
  boardStatus,
  clockTime,
  dayLabel,
  durationLabel,
  exportPresets,
  hhmmLabel,
  inputTime,
  lateLabel,
  networkLine,
  payRecordNote,
  rangeLabel,
  removeNetworkQuestion,
  shiftDay,
  shouldPromptCheckIn,
  statusLine,
  tapButtonLabel,
  tapDetail,
  tapLabel,
  wifiFreeLine,
} from './staffCheckIn'
import type { CheckInDay, CheckInTap, DaySummary } from '@/services/types/staffCheckIn'

const tap = (over: Partial<CheckInTap> = {}): CheckInTap => ({
  id: 't1',
  action: 'in',
  at: '2027-01-11T13:05:00.000Z', // 8:05 a.m. in Toronto (EST)
  state: 'counted',
  network: 'school',
  source: 'app',
  note: null,
  office: null,
  fixedBy: null,
  ...over,
})

const summary = (over: Partial<DaySummary> = {}): DaySummary => ({
  status: 'none',
  openIn: false,
  checkedInAt: null,
  checkedOutAt: null,
  minutesAtSchool: null,
  missingCheckOut: false,
  minutesLate: null,
  refusedCount: 0,
  corrected: false,
  absentNote: null,
  taps: [],
  ...over,
})

const day = (over: Partial<CheckInDay> = {}): CheckInDay => ({
  date: '2027-01-11',
  serverNow: '2027-01-11T13:00:00.000Z',
  networkCheck: true,
  onSchoolNetwork: true,
  wifiFree: null,
  canTapHere: true,
  schoolDay: true,
  scheduled: true,
  expected: { time: '08:30', label: '8:30 a.m.', rule: 'school_start', ruleLabel: 'School start time' },
  summary: summary(),
  seen: null,
  nextAction: 'in',
  canMarkAbsent: true,
  ...over,
})

describe('times', () => {
  it('writes instants as Toronto clock times, across daylight saving', () => {
    expect(clockTime('2027-01-11T13:05:00.000Z')).toBe('8:05 a.m.')
    expect(clockTime('2027-06-11T16:30:00.000Z')).toBe('12:30 p.m.')
    expect(clockTime(null)).toBe('')
    expect(inputTime('2027-01-11T13:05:00.000Z')).toBe('08:05')
    expect(inputTime('2027-01-11T04:59:00.000Z')).toBe('23:59')
  })

  it('writes HH:MM, durations and lateness', () => {
    expect(hhmmLabel('08:30')).toBe('8:30 a.m.')
    expect(hhmmLabel('12:00')).toBe('12:00 p.m.')
    expect(hhmmLabel('00:15')).toBe('12:15 a.m.')
    expect(durationLabel(445)).toBe('7 h 25 min')
    expect(durationLabel(45)).toBe('45 min')
    expect(durationLabel(120)).toBe('2 h')
    expect(lateLabel(0)).toBe('On time')
    expect(lateLabel(12)).toBe('12 min late')
    expect(lateLabel(null)).toBe('')
  })

  it('names days and moves them', () => {
    expect(dayLabel('2027-01-11')).toBe('Mon, Jan 11')
    expect(rangeLabel('2027-01-11', '2027-01-11')).toBe('Mon, Jan 11')
    expect(rangeLabel('2027-01-11', '2027-01-12')).toBe('Mon, Jan 11 – Tue, Jan 12')
    expect(shiftDay('2027-03-01', -1)).toBe('2027-02-28')
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('own card', () => {
  it('picks the button for where the day stands', () => {
    expect(tapButtonLabel(day())).toBe('Check in')
    expect(tapButtonLabel(day({ nextAction: 'out', summary: summary({ status: 'in' }) }))).toBe('Check out')
    expect(tapButtonLabel(day({ nextAction: 'in', summary: summary({ status: 'out' }) }))).toBe('Back in')
  })

  it('says where the day stands, from the last counted check-in', () => {
    expect(statusLine(summary())).toBe('Not checked in yet')
    expect(statusLine(summary({ status: 'absent' }))).toBe('Absent today')
    const back = tap({ id: 't3', at: '2027-01-11T18:00:00.000Z' })
    expect(statusLine(summary({ status: 'in', taps: [tap(), tap({ id: 't2', action: 'out' }), back] }))).toBe('Checked in at 1:00 p.m.')
    expect(statusLine(summary({ status: 'out', checkedOutAt: '2027-01-11T20:30:00.000Z' }))).toBe('Checked out at 3:30 p.m.')
  })

  it('says whether this device can check in', () => {
    expect(networkLine(day({ networkCheck: false }))).toBeNull()
    expect(networkLine(day())).toEqual({ text: 'On the school Wi-Fi', tone: 'good' })
    expect(networkLine(day({ unavailable: true, canTapHere: false, onSchoolNetwork: false }))).toBeNull()
    expect(networkLine(day({ onSchoolNetwork: false }))?.tone).toBe('warn')
    expect(networkLine(day({ onSchoolNetwork: false, wifiFree: { startDate: '2027-01-11', endDate: '2027-01-11', reason: 'Internet is down' } })))
      .toEqual({ text: 'Wi-Fi not needed today: Internet is down', tone: 'info' })
  })

  it('prompts only on a work day, before checking in, where a tap would be taken', () => {
    expect(shouldPromptCheckIn(day())).toBe(true)
    expect(shouldPromptCheckIn(null)).toBe(false)
    expect(shouldPromptCheckIn(day({ scheduled: false }))).toBe(false)
    expect(shouldPromptCheckIn(day({ canTapHere: false }))).toBe(false)
    // A read-only school takes none, whatever else the day says.
    expect(shouldPromptCheckIn(day({ unavailable: true }))).toBe(false)
    expect(shouldPromptCheckIn(day({ unavailable: false }))).toBe(true)
    expect(shouldPromptCheckIn(day({ summary: summary({ status: 'absent' }) }))).toBe(false)
  })

  it('explains what became of a tap', () => {
    expect(tapDetail(tap())).toBe('')
    expect(tapDetail(tap({ network: 'waived' }))).toBe('Wi-Fi not needed that day')
    expect(tapDetail(tap({ state: 'refused', network: 'refused' }))).toBe('Refused: not on the school Wi-Fi')
    expect(tapDetail(tap({ state: 'replaced', fixedBy: { by: 'Office', reason: 'Forgot to tap', removed: false } })))
      .toBe('Changed by the office · Forgot to tap')
    expect(tapDetail(tap({ source: 'office', office: { by: 'Ms. Admin', reason: 'Wi-Fi was down', replaces: null } })))
      .toBe('Office (Ms. Admin): Wi-Fi was down')
  })
})

describe("office's list", () => {
  const board = { date: '2027-01-11', today: '2027-01-11', schoolDay: true }

  it('labels each person', () => {
    expect(boardStatus({ scheduled: true, summary: summary() }, board)).toEqual({ label: 'Not in yet', tone: 'warn' })
    expect(boardStatus({ scheduled: true, summary: summary() }, { ...board, today: '2027-01-12' }).label).toBe('No check-in')
    expect(boardStatus({ scheduled: false, summary: summary() }, board).label).toBe('Not working')
    expect(boardStatus({ scheduled: true, summary: summary() }, { ...board, schoolDay: false }).label).toBe('Not working')
    expect(boardStatus({ scheduled: true, summary: summary({ status: 'in', taps: [tap()] }) }, board)).toEqual({ label: 'In since 8:05 a.m.', tone: 'good' })
    expect(boardStatus({ scheduled: true, summary: summary({ status: 'in', missingCheckOut: true, taps: [tap()] }) }, board).label).toBe('No check-out')
    expect(boardStatus({ scheduled: true, summary: summary({ status: 'absent' }) }, board).tone).toBe('bad')
  })

  it('counts who is in, not in yet, absent and late', () => {
    const people = [
      { scheduled: true, summary: summary({ status: 'in', minutesLate: 5 }) },
      { scheduled: true, summary: summary({ status: 'out', minutesLate: 0 }) },
      { scheduled: true, summary: summary() },
      { scheduled: false, summary: summary() },
      { scheduled: true, summary: summary({ status: 'absent' }) },
    ]
    expect(boardCounts(people, true)).toEqual({ in: 2, notIn: 1, absent: 1, late: 1 })
    expect(boardCounts(people, false).notIn).toBe(0)
  })
})

describe('shared labels', () => {
  it('names a tap, a refused try and the button after an absence', () => {
    expect(tapLabel(tap())).toBe('Checked in')
    expect(tapLabel(tap({ state: 'refused', action: 'out' }))).toBe('Tried to check out')
    expect(tapButtonLabel({ nextAction: 'in', summary: summary({ status: 'absent' }) })).toBe("I'm here after all")
  })

  it('says a past Wi-Fi-free day as "this day"', () => {
    const free = { startDate: '2027-01-11', endDate: '2027-01-11', reason: 'Router down' }
    expect(wifiFreeLine(free)).toBe('Wi-Fi not needed today: Router down')
    expect(wifiFreeLine(free, false)).toBe('Wi-Fi not needed this day: Router down')
  })

  it('flags lateness, refused tries and office changes on the board', () => {
    expect(boardFlags(summary({ checkedInAt: '2027-01-11T13:45:00.000Z', minutesLate: 15, refusedCount: 2, corrected: true })))
      .toEqual(['15 min late', '2 refused tries', 'Changed by the office'])
    expect(boardFlags(summary())).toEqual([])
  })

  it('points the office at the pay record only after they removed the tap behind it', () => {
    expect(payRecordNote({ summary: summary({ corrected: true }), payStatus: 'PRESENT' })).toMatch(/still says present/)
    expect(payRecordNote({ summary: summary(), payStatus: 'PRESENT' })).toBeNull()
    expect(payRecordNote({ summary: summary({ corrected: true, status: 'absent' }), payStatus: 'ABSENT' })).toBeNull()
  })

  it('asks before removing a network', () => {
    expect(removeNetworkQuestion('Main', true)).toMatch(/taken from anywhere again/)
    expect(removeNetworkQuestion('Main', false)).toBe('Remove Main? Check-ins from it will be refused.')
  })

  it('offers the pay period (never past today), this month and last month', () => {
    expect(exportPresets('2027-01-11', { startDate: '2026-12-26', endDate: '2027-01-25' })).toEqual([
      { label: 'Pay period', from: '2026-12-26', to: '2027-01-11' },
      { label: 'This month', from: '2027-01-01', to: '2027-01-11' },
      { label: 'Last month', from: '2026-12-01', to: '2026-12-31' },
    ])
    expect(exportPresets('2027-03-05', null)[1]).toEqual({ label: 'Last month', from: '2027-02-01', to: '2027-02-28' })
  })
})

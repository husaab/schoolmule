import { afterEach, describe, expect, it, vi } from 'vitest'
import { torontoToday, trialDate, trialDay, type TrialMoment } from './trialDates'

const MOMENTS: TrialMoment[] = ['start', 'reminder', 'lastFreeDay', 'readOnly']
const from = (today: string) => MOMENTS.map((m) => trialDate(today, m))

describe('the days of a trial that begins today', () => {
  afterEach(() => vi.useRealTimers())

  it('today is Toronto’s day, late in the evening too', () => {
    vi.useFakeTimers({ now: new Date('2027-01-03T04:30:00Z') })
    expect(torontoToday()).toBe('2027-01-02')
  })

  it('the last free day and the last day of the extra week are worked in full', () => {
    expect(from('2027-01-02')).toEqual(['January 2', 'January 25', 'February 1', 'February 9'])
  })

  it('over the end of a year, and over both changes of the clocks', () => {
    expect(from('2026-12-20')).toEqual(['December 20', 'January 12', 'January 19', 'January 27'])
    expect(from('2027-03-01')).toEqual(['March 1', 'March 24', 'March 31', 'April 8'])
    expect(from('2027-10-20')).toEqual(['October 20', 'November 12', 'November 19', 'November 27'])
  })

  it('before the day is known, how far away each is', () => {
    expect(MOMENTS.map(trialDay)).toEqual(['Today', 'In 23 days', 'In 30 days', 'In 38 days'])
  })
})

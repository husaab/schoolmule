import { describe, expect, it } from 'vitest'
import { clock, fromTimeValue, timeSpan, toTimeValue } from './time'

describe('clock', () => {
  it('writes minutes as a 12-hour clock without am or pm, like the mockup', () => {
    expect(clock(510)).toBe('8:30')
    expect(clock(900)).toBe('3:00')
    expect(clock(720)).toBe('12:00')
    expect(clock(765)).toBe('12:45')
    expect(clock(0)).toBe('12:00')
    expect(clock(1439)).toBe('11:59')
  })

  it('joins a span with "to", never a dash', () => {
    expect(timeSpan(590, 605)).toBe('9:50 to 10:05')
  })
})

describe('time inputs', () => {
  it('round-trips the value of an <input type="time">', () => {
    expect(toTimeValue(510)).toBe('08:30')
    expect(toTimeValue(905)).toBe('15:05')
    expect(fromTimeValue('08:30')).toBe(510)
    expect(fromTimeValue('15:05')).toBe(905)
  })

  it('gives null for anything that is not a time', () => {
    expect(fromTimeValue('')).toBeNull()
    expect(fromTimeValue('25:00')).toBeNull()
    expect(fromTimeValue('9')).toBeNull()
  })
})

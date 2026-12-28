import { describe, expect, it } from 'vitest'
import type { PublishedSession, ScheduleClosure } from '@/services/types/schedulePlanner'
import { nextSchoolDay } from './myScheduleUtils'

const session = (dayOfWeek: number, startMin: number) => ({ sessionId: `${dayOfWeek}-${startMin}`, dayOfWeek, startMin, endMin: startMin + 45 }) as PublishedSession
const closed = (startDate: string, endDate: string) => ({ title: 'Closed', startDate, endDate }) as ScheduleClosure
const week = [1, 2, 3, 4, 5].flatMap((day) => [session(day, 600), session(day, 525)])

describe('nextSchoolDay', () => {
  const breakTime = closed('2026-12-21', '2027-01-01')

  it('skips the rest of the break and the weekend after it', () => {
    const next = nextSchoolDay({ sessions: week, closures: [breakTime] }, new Date(2026, 11, 28, 15, 30))
    expect(next?.label).toBe('Monday, January 4')
    expect(next?.sessions.map((s) => s.startMin)).toEqual([525, 600])
  })

  it('skips a closure that follows straight on, and days with no classes', () => {
    const next = nextSchoolDay({ sessions: [session(3, 525)], closures: [breakTime, closed('2027-01-04', '2027-01-06')] }, new Date(2026, 11, 28))
    expect(next?.label).toBe('Wednesday, January 13')
  })

  it('says nothing when no classes are near', () => {
    expect(nextSchoolDay({ sessions: week, closures: [closed('2027-06-25', '2027-12-31')] }, new Date(2027, 5, 26))).toBeNull()
    expect(nextSchoolDay({ sessions: [], closures: [] }, new Date(2026, 11, 28))).toBeNull()
  })
})

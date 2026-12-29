import { describe, expect, it } from 'vitest'
import type { FixedBlock, PublishedSession, ScheduleClosure } from '@/services/types/schedulePlanner'
import { breaksForDay, nextSchoolDay, periodsAround, sessionClassLine, toGridFixedBlocks, toGridSession } from './myScheduleUtils'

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

describe('periodsAround', () => {
  const lesson = (over: Partial<PublishedSession>) =>
    ({ sessionId: 's', classGroupName: 'Grade 1', courseName: 'Gym', teacherName: 'Test Teacher', dayOfWeek: 1, startMin: 540, endMin: 585, ...over }) as PublishedSession
  // Gym for Grade 1 and Grade 2 together: the whole-school store sends a row per class.
  const combined = { lessonId: 'gym', classGroupIds: ['g1', 'g2'], classGroupNames: ['Grade 1', 'Grade 2'] }
  const gym = [lesson({ sessionId: 'gym', ...combined }), lesson({ sessionId: 'gym:g2', classGroupName: 'Grade 2', ...combined })]
  const math = lesson({ sessionId: 'math', courseName: 'Math', teacherName: 'Sample Teacher', startMin: 600, endMin: 645 })

  it('has the teacher of a combined lesson in class once, and up next once', () => {
    expect(periodsAround([...gym, math], 550).now.map((s) => s.teacherName)).toEqual(['Test Teacher'])
    expect(periodsAround([...gym, math], 500).next.map((s) => s.teacherName)).toEqual(['Test Teacher'])
    expect(periodsAround([...gym, math], 590).next.map((s) => s.teacherName)).toEqual(['Sample Teacher'])
  })

  it('keeps two lessons published before combined lessons, even for one teacher at one time', () => {
    const art = lesson({ sessionId: 'art', courseName: 'Art' })
    const music = lesson({ sessionId: 'music', courseName: 'Music', classGroupName: 'Grade 2' })
    expect(periodsAround([art, music], 550).now.map((s) => s.sessionId)).toEqual(['art', 'music'])
  })
})

describe("a teacher's own timetable names every class of a combined lesson", () => {
  const own = (over: Partial<PublishedSession>) =>
    ({ sessionId: 'gym', classGroupId: 'g1', classGroupName: 'Grade 1', courseName: 'Gym', teacherName: 'Test Teacher', dayOfWeek: 1, startMin: 540, endMin: 585, roomName: 'Gym Hall', ...over }) as PublishedSession
  const combined = own({ lessonId: 'gym', classGroupIds: ['g1', 'g2'], classGroupNames: ['Grade 1', 'Grade 2'] })
  const legacy = own({ sessionId: 'old' })

  it('week view card subtitle', () => {
    expect(toGridSession(combined).subtitle).toBe('Grade 1 and Grade 2')
    expect(toGridSession(legacy).subtitle).toBe('Grade 1')
  })

  it('day view and navbar line', () => {
    expect(sessionClassLine(combined)).toBe('Grade 1 and Grade 2')
    expect(sessionClassLine(legacy)).toBe('Grade 1')
    expect(sessionClassLine({ ...combined, classGroupNames: ['Grade 1', 'Grade 2', 'Grade 3'] })).toBe('Grade 1, Grade 2 and Grade 3')
  })

  const blocks: FixedBlock[] = [
    { dayOfWeek: 1, startMin: 600, endMin: 615, label: 'Snack', classGroupIds: ['g2'] },
    { dayOfWeek: 1, startMin: 700, endMin: 740, label: 'Lunch', classGroupIds: [] },
  ] as unknown as FixedBlock[]

  it('breaks of every class of the lesson count', () => {
    expect(breaksForDay(blocks, 1, [combined]).map((b) => b.label)).toContain('Snack')
    expect(breaksForDay(blocks, 1, [legacy]).map((b) => b.label)).not.toContain('Snack')
    expect(toGridFixedBlocks(blocks, [combined]).map((b) => b.label)).toContain('Snack')
  })
})

import { describe, expect, it } from 'vitest'
import { groupByView, sessionKey, swapSessions } from './sessions'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'

describe('sessionKey', () => {
  it('matches the planner convention', () => {
    expect(sessionKey({ courseId: 'math', sessionIndex: 1 })).toBe('math:1')
  })
})

describe('swapSessions', () => {
  it('swaps day and start, and keeps each teacher with their lesson', () => {
    const before = mapleSessions()
    const out = swapSessions(before, 'math:0', 'pe:0')
    const math = out.find((s) => sessionKey(s) === 'math:0')!
    const pe = out.find((s) => sessionKey(s) === 'pe:0')!
    expect([math.day, math.startMin, math.endMin]).toEqual([1, 605, 645])
    expect([pe.day, pe.startMin, pe.endMin]).toEqual([1, 510, 550])
    expect(math.teacherId).toBe('t1')
    expect(pe.teacherId).toBe('t2')
    expect(pe.roomId).toBe('gym')
  })

  it('swaps across days and keeps each lesson its own length', () => {
    const sessions = mapleSessions()
    sessions[1] = { ...sessions[1], endMin: 630 } // an 80 minute double
    const out = swapSessions(sessions, 'math:0', 'math:1')
    expect(out[0]).toMatchObject({ day: 2, startMin: 550, endMin: 590 })
    expect(out[1]).toMatchObject({ day: 1, startMin: 510, endMin: 590 })
  })

  it('does not mutate, and ignores unknown keys', () => {
    const sessions = mapleSessions()
    const snapshot = JSON.stringify(sessions)
    swapSessions(sessions, 'math:0', 'pe:0')
    expect(JSON.stringify(sessions)).toBe(snapshot)
    expect(swapSessions(sessions, 'math:0', 'nope:0')).toEqual(sessions)
  })
})

describe('groupByView', () => {
  const setup = mapleSetup()
  const sessions = mapleSessions()
  it('groups by class, counting a combined lesson for every group in it', () => {
    expect(groupByView(sessions, setup, 'class', 'g5').map(sessionKey)).toEqual(['pe:0'])
    expect(groupByView(sessions, setup, 'class', 'g4').map(sessionKey)).toEqual(['math:0', 'pe:0', 'math:1'])
  })
  it('groups by teacher, room and day, in week order', () => {
    expect(groupByView(sessions, setup, 'teacher', 't1').map(sessionKey)).toEqual(['math:0', 'math:1'])
    expect(groupByView(sessions, setup, 'room', 'gym').map(sessionKey)).toEqual(['pe:0'])
    expect(groupByView(sessions, setup, 'day', 'mon').map(sessionKey)).toEqual(['math:0', 'pe:0'])
    expect(groupByView(sessions, setup, 'day', '2').map(sessionKey)).toEqual(['math:1'])
  })
})

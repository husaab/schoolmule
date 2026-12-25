import { describe, expect, it } from 'vitest'
import { moveReason, offeredReasons, reasonLine } from './attendanceReasons'

const reason = (reasonId: string, retired = false) => ({ reasonId, label: reasonId, excused: true, retired, inUse: false })
const list = [reason('a'), reason('old', true), reason('b')]
const ids = (l: { reasonId: string }[]) => l.map((r) => r.reasonId)

describe('attendance reasons', () => {
  it('says whether a reason is excused, and nothing of the kind without one', () => {
    expect(reasonLine('Sick', true)).toBe('Sick · Excused')
    expect(reasonLine('Travel', false)).toBe('Travel · Unexcused')
    expect(reasonLine(null, null)).toBe('No reason given')
  })
  it('offers a retired reason only to the mark that has it', () => {
    expect(ids(offeredReasons(list, null))).toEqual(['a', 'b'])
    expect(ids(offeredReasons(list, 'old'))).toEqual(['a', 'old', 'b'])
  })
  it('moves a reason past the retired ones, and stops at the ends', () => {
    expect(ids(moveReason(list, 'b', -1))).toEqual(['b', 'old', 'a'])
    expect(ids(moveReason(list, 'a', -1))).toEqual(['a', 'old', 'b'])
  })
})

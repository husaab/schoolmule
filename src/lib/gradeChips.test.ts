import { describe, expect, it } from 'vitest'
import { gradeChips } from './gradeChips'
import type { GradeValue } from './schoolUtils'

const of = (...grades: unknown[]) => grades.map((grade) => ({ grade: grade as GradeValue | null }))

describe('gradeChips', () => {
  it('lists each grade once, kindergarten first', () => {
    expect(gradeChips(of(5, 'SK', 1, 'JK', 5)).map((c) => c.label)).toEqual(['All grades', 'JK', 'SK', 'Gr 1', 'Gr 5'])
  })

  it('writes the value the URL filter holds', () => {
    expect(gradeChips(of(5)).map((c) => c.value)).toEqual(['', '5'])
  })

  it('leaves out students with no grade', () => {
    expect(gradeChips(of(null, 3)).map((c) => c.value)).toEqual(['', '3'])
  })

  it('keeps the grade being filtered on when nobody is left in it', () => {
    expect(gradeChips(of(1), '4').map((c) => c.value)).toEqual(['', '1', '4'])
    expect(gradeChips(of(1, 4), '4').map((c) => c.value)).toEqual(['', '1', '4'])
  })
})

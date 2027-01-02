import { describe, expect, it } from 'vitest'
import { gradeRank, gradesUpTo, isSecondaryGrade } from './grades'
import { getGradeNumericValue, getGradeOptions } from './schoolUtils'

describe('the grades a school has', () => {
  const k8 = ['JK', 'SK', '1', '2', '3', '4', '5', '6', '7', '8']

  it('is JK to 8 without high school, whatever is asked', () => {
    for (const top of [null, undefined, '', '4', 'x']) expect(gradesUpTo(top), String(top)).toEqual(k8)
    expect(getGradeOptions().map((o) => o.label)).toEqual(k8)
  })

  it('goes on to the highest grade where high school is on', () => {
    expect(gradesUpTo('10')).toEqual([...k8, '9', '10'])
    expect(getGradeOptions('12').slice(-4).map((o) => o.value)).toEqual([9, 10, 11, 12])
  })

  it('sorts 10 after 9, as text or as a number', () => {
    expect(['10', '9', 'SK', 'JK', '12'].sort((a, b) => getGradeNumericValue(a) - getGradeNumericValue(b))).toEqual(['JK', 'SK', '9', '10', '12'])
    expect(gradeRank(11)).toBe(11)
    expect(gradeRank('13')).toBeNull()
  })

  it('knows which grades are high school', () => {
    expect(['8', '9', 12, null].map(isSecondaryGrade)).toEqual([false, true, true, false])
  })
})

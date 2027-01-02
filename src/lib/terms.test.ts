import { describe, expect, it } from 'vitest'
import { activeTermFor, activeTermNames, activeTermsLabel, closestTerm, splitTerms, termOptionLabel, termsForGrade, termsOfGrades } from './terms'

type TermLike = { name: string; isActive: boolean; highSchool?: boolean }
const t1: TermLike = { name: 'Term 1', isActive: true }
const t2 = { name: 'Term 2', isActive: false, highSchool: false }
const fall = { name: 'Fall', isActive: true, highSchool: true }
const winter = { name: 'Winter', isActive: false, highSchool: true }

describe('terms of a grade', () => {
  it('are everyone’s in a school with one set', () => {
    for (const grade of [undefined, null, 'JK', '5', '11']) expect(termsForGrade([t1, t2], grade)).toEqual([t1, t2])
    expect(splitTerms([t1, t2])).toBe(false)
    expect(activeTermNames([t1, t2])).toEqual(['Term 1'])
    expect(activeTermNames([t2])).toEqual([])
    expect(activeTermsLabel([])).toBeUndefined()
  })

  it('are its own where the high school has its own', () => {
    const all = [fall, t1, winter, t2]
    expect(termsForGrade(all, '10')).toEqual([fall, winter])
    expect(termsForGrade(all, 8)).toEqual([t1, t2])
    expect(termsForGrade(all)).toEqual([t1, t2])
    expect(termsOfGrades(all, ['3', '11'])).toEqual(all)
    expect(termsOfGrades(all, ['11'])).toEqual([fall, winter])
    expect(termsOfGrades(all)).toEqual(all)
    expect(activeTermFor(all, '12')).toBe(fall)
    expect(activeTermFor(all)).toBe(t1)
    expect(activeTermsLabel(all)).toBe('Term 1 and Fall')
    expect(all.map(termOptionLabel)).toEqual(['Fall (Grades 9 to 12)', 'Term 1', 'Winter (Grades 9 to 12)', 'Term 2'])
  })

  it('has a closest one among the others, by its first day', () => {
    const [s1, s2] = [{ startDate: '2026-09-08' }, { startDate: '2027-02-08' }]
    expect(closestTerm({ startDate: '2027-02-01' }, [s1, s2])).toBe(s2)
    expect(closestTerm({ startDate: '2026-09-02' }, [s2, s1])).toBe(s1)
    expect(closestTerm(undefined, [s1, s2])).toBe(s1)
    expect(closestTerm({ startDate: '2026-09-02' }, [])).toBeUndefined()
  })

  it('are all of them in a school that only has high school terms', () => {
    expect(termsForGrade([fall, winter])).toEqual([fall, winter])
    expect(activeTermNames([fall, winter])).toEqual(['Fall'])
  })
})

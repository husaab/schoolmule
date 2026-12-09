import { describe, expect, it } from 'vitest'
import {
  childrenFor,
  gradeFits,
  gradePhrase,
  gradeWord,
  isLimited,
  joinAnd,
  limitLine,
  limitPhrase,
  orderedGrades,
  sameGrade,
  shownLimitLine,
} from './shopLimits'

describe('the grade phrase', () => {
  it('names one grade', () => {
    expect(gradePhrase(['5'])).toBe('Grade 5')
    expect(gradePhrase(['JK'])).toBe('JK')
    expect(gradePhrase(['Grade 7'])).toBe('Grade 7')
  })

  it('reads three or more in a row as "to", and names two in a row both', () => {
    expect(gradePhrase(['1', '2', '3'])).toBe('Grades 1 to 3')
    expect(gradePhrase(['3', '1', '2'])).toBe('Grades 1 to 3')
    expect(gradePhrase(['1', '2'])).toBe('Grades 1 and 2')
    expect(gradePhrase(['JK', 'SK'])).toBe('JK and SK')
    expect(gradePhrase(['JK', 'SK', '1', '2'])).toBe('JK to Grade 2')
  })

  it('lists grades that aren’t in a row', () => {
    expect(gradePhrase(['1', '3', '5'])).toBe('Grades 1, 3 and 5')
    expect(gradePhrase(['1', '2', '3', '5'])).toBe('Grades 1 to 3 and 5')
    expect(gradePhrase(['5', '6', '7', '8', 'JK'])).toBe('JK and Grades 5 to 8')
    expect(gradePhrase(['JK', '3'])).toBe('JK and Grade 3')
    expect(gradePhrase(['JK', 'SK', '1', '2', '5'])).toBe('JK to Grade 2 and Grade 5')
  })

  it('reads each grade once, whatever its case or "Grade" prefix', () => {
    expect(orderedGrades(['2', 'Grade 2', 'sk', 'SK', '10', '1'])).toEqual(['sk', '1', '2', '10'])
    expect(gradePhrase(['2', 'Grade 2'])).toBe('Grade 2')
    expect(sameGrade('Grade 05', '5')).toBe(true)
    expect(sameGrade('jk', 'JK')).toBe(true)
    expect(sameGrade(null, '5')).toBe(false)
    expect(gradeWord('sk')).toBe('SK')
    expect(gradeWord('12')).toBe('Grade 12')
  })

  it('is empty for no grades', () => {
    expect(gradePhrase([])).toBe('')
    expect(joinAnd([])).toBe('')
    expect(joinAnd(['a', 'b', 'c'])).toBe('a, b and c')
  })
})

describe('the limit line', () => {
  it('says who it’s for and how many, in the spec’s words', () => {
    expect(limitLine({ grades: ['1', '2', '3'], limitQty: 1, limitPer: 'student' })).toBe('For Grades 1 to 3 · 1 per student')
    expect(limitLine({ grades: ['5'] })).toBe('For Grade 5')
    expect(limitLine({ grades: ['JK', 'SK'] })).toBe('For JK and SK')
    expect(limitLine({ limitQty: 2, limitPer: 'family' })).toBe('2 per family')
    expect(limitLine({})).toBeNull()
    expect(limitLine({ grades: [], limitQty: null, limitPer: null })).toBeNull()
    // Half a limit is none.
    expect(limitPhrase(2, null)).toBeNull()
    expect(limitPhrase(null, 'student')).toBeNull()
  })

  it('shows the server’s line when it sends one, else the same from what the product carries', () => {
    expect(shownLimitLine({ limitLine: 'For Grades 1 to 3 · 1 per student', grades: ['9'] })).toBe('For Grades 1 to 3 · 1 per student')
    expect(shownLimitLine({ limitLine: null, grades: ['5'] })).toBe('For Grade 5')
    expect(shownLimitLine({})).toBeNull()
  })

  it('knows a product is limited', () => {
    expect(isLimited({ grades: ['1'] })).toBe(true)
    expect(isLimited({ limitLine: '1 per student' })).toBe(true)
    expect(isLimited({ limitQty: 2 })).toBe(true)
    expect(isLimited({ grades: [], limitLine: null })).toBe(false)
  })
})

describe('whether a child fits', () => {
  const kids = [
    { studentId: 'noor', name: 'Noor', grade: '5' },
    { studentId: 'zayd', name: 'Zayd', grade: '2' },
    { studentId: 'sami', name: 'Sami', grade: null },
  ]

  it('fits every child to a product for everyone, and only those in its grades otherwise', () => {
    expect(gradeFits([], '5')).toBe(true)
    expect(gradeFits(null, null)).toBe(true)
    expect(gradeFits(['1', '2', '3'], '2')).toBe(true)
    expect(gradeFits(['1', '2', '3'], '5')).toBe(false)
    // A grade the page doesn't know isn't taken to fit; the server decides.
    expect(gradeFits(['1'], null)).toBe(false)
    expect(childrenFor(kids, ['1', '2', '3']).map((k) => k.studentId)).toEqual(['zayd'])
    expect(childrenFor(kids, []).length).toBe(3)
  })
})

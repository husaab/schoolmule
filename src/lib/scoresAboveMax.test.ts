import { describe, expect, it } from 'vitest'
import { aboveMaxLine, scoresAboveMax } from './scoresAboveMax'

const project = { assessmentId: 'p', name: 'In-Class Project', maxScore: 10, isParent: false, parentAssessmentId: null }
const quiz = { assessmentId: 'q', name: 'Quiz 1', maxScore: '30', isParent: false, parentAssessmentId: 'tests' }
const tests = { assessmentId: 'tests', name: 'Tests', maxScore: null, isParent: true, parentAssessmentId: null }
const row = (assessment_id: string, score: number | string | null, status: 'graded' | 'missing' | 'excused' = 'graded') => ({ assessment_id, score, status })

describe('scoresAboveMax', () => {
  it('finds the assessments whose marks go past their maximum', () => {
    const rows = [row('p', 19), row('p', 20), row('p', 10), row('q', 30), row('q', '31.5'), row('tests', 90)]
    expect(scoresAboveMax([project, quiz, tests], rows)).toEqual([
      { assessmentId: 'p', name: 'In-Class Project', max: 10, count: 2, highest: 20, inCategory: false },
      { assessmentId: 'q', name: 'Quiz 1', max: 30, count: 1, highest: 31.5, inCategory: true },
    ])
  })

  it('leaves out blank and excused cells, and reads no maximum as 100', () => {
    expect(scoresAboveMax([project], [row('p', null), row('p', ''), row('p', 19, 'excused'), row('p', null, 'missing')])).toEqual([])
    expect(scoresAboveMax([{ ...project, maxScore: null }], [row('p', 100)])).toEqual([])
  })
})

describe('aboveMaxLine', () => {
  it('says what is wrong and what it does to the totals', () => {
    const base = { assessmentId: 'p', name: 'In-Class Project', max: 10, count: 18, highest: 20, inCategory: false }
    expect(aboveMaxLine(base)).toBe('18 scores on In-Class Project are above its maximum of 10 (the highest is 20), so totals are too high.')
    expect(aboveMaxLine({ ...base, count: 1, highest: 19 })).toBe("1 score on In-Class Project is above its maximum of 10 (it is 19), so that student's total is too high.")
    expect(aboveMaxLine({ ...base, count: 2, inCategory: true })).toBe('2 scores on In-Class Project are above its maximum of 10 (the highest is 20), so each counts as full marks.')
  })
})

import { describe, expect, it } from 'vitest'
import { needsYou } from './needsYou'

const cls = (classId: string, subject: string, ungradedAssessments = 0, unpublishedGraded = 0, missingCount = 0) =>
  ({ classId, grade: '5', subject, ungradedAssessments, unpublishedGraded, missingCount })
const item = (itemId: string, title: string, turnedInCount: number) =>
  ({ itemId, classId: 'c1', classLabel: 'Grade 5 Art', title, turnedInCount })

describe('needsYou', () => {
  it('is empty when nothing is waiting', () => {
    expect(needsYou([cls('c1', 'Art')], [item('i1', 'Sketch', 0)])).toEqual([])
    expect(needsYou([], [])).toEqual([])
  })

  it('counts across classes and leads to the one with the most', () => {
    const rows = needsYou([cls('c1', 'Art', 4, 1, 3), cls('c2', 'Math', 5, 0, 17)], [])
    expect(rows).toEqual([
      { key: 'score', count: 9, label: 'assessments have no scores yet', detail: '5 of them in Gr 5 Math', to: { classId: 'c2' } },
      { key: 'publish', count: 1, label: 'graded assessment to publish to parents', detail: 'Gr 5 Art', to: { classId: 'c1' } },
      { key: 'missing', count: 20, label: 'scores marked missing', detail: '17 of them in Gr 5 Math', to: { classId: 'c2' } },
    ])
  })

  it('puts turned-in work first and opens the item with the most', () => {
    const [row] = needsYou([cls('c1', 'Art', 1)], [item('i1', 'Sketch', 2), item('i2', 'Poster', 5)])
    expect(row).toEqual({
      key: 'review', count: 7, label: 'turned in, ready to grade', detail: '5 of them in Poster, Grade 5 Art', to: { classId: 'c1', itemId: 'i2' },
    })
  })
})

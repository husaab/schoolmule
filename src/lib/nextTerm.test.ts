import { describe, expect, it } from 'vitest'
import type { NextTermPlan, NextTermPreview } from '@/services/types/nextTerm'
import {
  START_CHOICE, buildRequest, confirmLines, extraDecisions, gradeBlocks, gradesPhrase, hasChanges, matchingGradesLine, nameList,
  onlyInNextNotes, preparableTermIds, resultLine, teacherDecisions, totalRows, totalsOf, withFlip,
} from './nextTerm'

const from = { termId: 't1', name: 'Term 1', startDate: '2026-09-02', endDate: '2027-01-31', isActive: true }
const to = { termId: 't2', name: 'Term 2', startDate: '2027-02-01', endDate: '2027-06-30', isActive: false }
const EMPTY: NextTermPlan = {
  fromCount: 0, toCount: 0, grades: [], newClasses: [], studentsToAdd: [], coTeachersToAdd: [], teacherChanges: [], extraStudents: [], onlyInNext: [], emptyGradebooks: [],
}
const add = (studentId: string, grade: string, ...subjects: string[]) =>
  subjects.map((subject) => ({ classId: `${grade}-${subject}`, grade, subject, studentId, studentName: `Student ${studentId}` }))
const PLAN: NextTermPlan = {
  ...EMPTY,
  grades: ['1', 'JK', '5', '7'],
  newClasses: [{ classId: 'jk-q', grade: 'JK', subject: 'Quran', teacherName: 'Ms Q', studentCount: 19, hasAssessments: true }],
  studentsToAdd: [...add('a', '1', 'Art', 'Math'), ...add('b', '1', 'Math', 'Art'), ...add('c', '1', 'Art'), ...add('d', 'JK', 'Junior Kindergarten')],
  coTeachersToAdd: [{ classId: 'jk-k', grade: 'JK', subject: 'Junior Kindergarten', teacherId: 'h', teacherName: 'Mr H' }],
  teacherChanges: ['4', '5', '6'].map((grade) => ({
    classId: `${grade}-fr`, grade, subject: 'French', from: { teacherId: 'n', name: 'Ms New' }, current: { teacherId: 'o', name: 'Ms Old' },
  })),
  extraStudents: [
    { ...add('x', 'SK', 'Senior Kindergarten')[0], hasMarks: false },
    { ...add('y', 'SK', 'Senior Kindergarten')[0], hasMarks: false },
    { ...add('z', '2', 'Art')[0], hasMarks: true },
  ],
  onlyInNext: [{ classId: 'o', grade: '8', subject: 'Quran', teacherName: 'Mr O', studentCount: 1, archivedBefore: true }],
  emptyGradebooks: [{ classId: '1-Art', grade: '1', subject: 'Art' }],
}
const preview = (plan: NextTermPlan): NextTermPreview => ({ from, to, reason: null, plan })

describe('wording', () => {
  it('names grades and people', () => {
    expect(gradesPhrase(['8', '4', '5', '6', '7'])).toBe('grades 4 to 8')
    expect(gradesPhrase(['5', '7'])).toBe('grades 5 and 7')
    expect(gradesPhrase(['SK', '3', '1', '2'])).toBe('SK and grades 1 to 3')
    expect(gradesPhrase(['1', '2'])).toBe('grades 1 and 2')
    expect(gradesPhrase(['1', 'JK'])).toBe('JK and Grade 1')
    expect(gradesPhrase(['4'])).toBe('Grade 4')
    expect(nameList(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 others')
  })
})

describe('gradeBlocks', () => {
  const blocks = gradeBlocks(PLAN)
  it('goes in school order, and puts students missing from the same classes together', () => {
    expect(blocks.map((b) => b.label)).toEqual(['JK', 'Grade 1'])
    expect(blocks[1].studentGroups.map((g) => [g.where, g.subjects, g.students.map((s) => s.studentId)])).toEqual([
      ['2 classes', ['Art', 'Math'], ['a', 'b']], ['Art', ['Art'], ['c']],
    ])
    expect(blocks[0].helpers).toMatchObject([{ name: 'Mr H', where: 'Junior Kindergarten' }])
  })
  it('sums each grade up in a line', () => {
    expect(blocks[0].summary).toBe('1 new class, 1 student missing from Junior Kindergarten, 1 co-teacher missing')
    expect(blocks[1].summary).toBe('3 students missing')
    expect(matchingGradesLine(PLAN, blocks, 'Term 1')).toBe('Grades 5 and 7 already match Term 1.')
  })
})

describe('decisions', () => {
  it('asks once about a subject that changed hands in several grades', () => {
    expect(teacherDecisions(PLAN, from, to)).toMatchObject([{
      title: 'French, grades 4 to 6, has a different teacher', body: 'Term 1 has Ms New. Term 2 has Ms Old.',
      keepLabel: 'Keep Ms Old', changeLabel: 'Use Ms New', classIds: ['4-fr', '5-fr', '6-fr'],
    }])
  })
  it('asks about extra students, and only mentions the ones with marks', () => {
    const { ask, stay } = extraDecisions(PLAN, from, to)
    expect(ask).toHaveLength(1)
    expect(ask[0].title).toBe('2 students are in Senior Kindergarten only in Term 2')
    expect(ask[0].places).toHaveLength(2)
    expect(stay).toEqual(['Student z is in Grade 2 Art only in Term 2, with marks there already, so they stay.'])
  })
  it('mentions classes only the next term has', () => {
    expect(onlyInNextNotes(PLAN, from, to)[0]).toMatchObject({ title: 'Grade 8 Quran is only in Term 2' })
    expect(onlyInNextNotes(PLAN, from, to)[0].body).toContain('Mr O, 1 student. Its Term 1 class is archived.')
  })
})

describe('the request', () => {
  it('starts with every addition and no replacement or removal', () => {
    const r = buildRequest(preview(PLAN), START_CHOICE)!
    expect(r).toMatchObject({ fromTermId: 't1', toTermId: 't2', newClassIds: ['jk-q'], teacherClassIds: [], removals: [], copyAssessments: false })
    expect(r.students).toHaveLength(6)
    expect(r.coTeachers).toEqual([{ classId: 'jk-k', teacherId: 'h' }])
    expect(totalsOf(preview(PLAN), START_CHOICE)).toEqual({ classes: 1, students: 4, coTeachers: 1, teachers: 0, removed: 0, gradebooks: 0 })
  })
  it('leaves out what was unticked and includes what was picked', () => {
    const choice = {
      off: withFlip(withFlip(new Set(), 's:1:a', true), 'c:jk-q', true),
      change: new Set([teacherDecisions(PLAN, from, to)[0].key, extraDecisions(PLAN, from, to).ask[0].key]),
      copyAssessments: true,
    }
    const r = buildRequest(preview(PLAN), choice)!
    expect(r.newClassIds).toEqual([])
    expect(r.students.some((s) => s.studentId === 'a')).toBe(false)
    expect(r.teacherClassIds).toEqual(['4-fr', '5-fr', '6-fr'])
    expect(r.removals.map((s) => s.studentId)).toEqual(['x', 'y'])
    expect(totalsOf(preview(PLAN), choice)).toMatchObject({ classes: 0, students: 3, teachers: 3, removed: 2, gradebooks: 1 })
    expect(confirmLines(preview(PLAN), choice)).toEqual([
      '3 students are added to classes they are missing from', '1 co-teacher is added', '3 classes change to their Term 1 teacher',
      '2 students are taken out of classes only Term 2 has them in', "Term 1's assessments are copied into 1 gradebook, without marks",
    ])
  })
  it('says when teachers stay, and has nothing to do for two terms that match', () => {
    expect(confirmLines(preview(PLAN), START_CHOICE)).toContain('3 classes keep the teacher they have in Term 2')
    expect(hasChanges(totalsOf(preview(EMPTY), { ...START_CHOICE, copyAssessments: true }))).toBe(false)
    expect(totalRows(totalsOf(preview(EMPTY), START_CHOICE), EMPTY)).toEqual([])
    expect(totalRows(totalsOf(preview(PLAN), { ...START_CHOICE, off: new Set(['c:jk-q']) }), PLAN).map((r) => [r.key, r.n])).toEqual([['classes', 0], ['students', 4], ['coTeachers', 1]])
    expect(buildRequest({ from, to: null, reason: 'no_next_term', plan: null }, START_CHOICE)).toBeNull()
  })
})

it('says what was done', () => {
  const none = { classesCreated: 0, studentsAdded: 0, placesAdded: 0, studentsRemoved: 0, coTeachersAdded: 0, teachersChanged: 0, assessmentsCopied: 0, gradebooksFilled: 0 }
  expect(resultLine({ ...none, classesCreated: 7, studentsAdded: 29 })).toBe('7 classes created and 29 students added.')
  expect(resultLine(none)).toBe('Nothing needed changing.')
})

it('offers to prepare a term that has one before it and is not over', () => {
  const t = (termId: string, startDate: string, endDate: string) => ({ termId, startDate, endDate })
  const terms = [t('3', '2027-04-01', '2027-06-30'), t('1', '2026-09-01', '2026-12-20'), t('2', '2027-01-05', '2027-03-30T04:00:00.000Z')]
  expect(preparableTermIds(terms, '2026-12-29')).toEqual(['2', '3'])
  expect(preparableTermIds(terms, '2027-04-02')).toEqual(['3'])
})

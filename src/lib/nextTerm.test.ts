import { describe, expect, it } from 'vitest'
import type { NextTermPlan, NextTermPreview } from '@/services/types/nextTerm'
import {
  START_CHOICE, afterwards, buildRequest, confirmLines, extraDecisions, gradeBlocks, gradesPhrase, hasChanges, matchingGradesLine, nameList,
  nothingToCompare, notesOf, preparableTermIds, resultLine, teacherDecisions, termsLine, totalRows, totalsOf, viewOf, withFlip,
} from './nextTerm'

const from = { termId: 't1', name: 'Term 1', startDate: '2026-09-02', endDate: '2027-01-31', isActive: true }
const to = { termId: 't2', name: 'Term 2', startDate: '2027-02-01', endDate: '2027-06-30', isActive: false }
const EMPTY: NextTermPlan = {
  fromCount: 0, toCount: 0, grades: [], newClasses: [], studentsToAdd: [], coTeachersToAdd: [], teacherChanges: [], extraStudents: [], movedStudents: [], onlyInNext: [], emptyGradebooks: [],
}
const add = (studentId: string, grade: string, ...subjects: string[]) =>
  subjects.map((subject) => ({ classId: `${grade}-${subject}`, grade, subject, section: null, studentId, studentName: `Student ${studentId}` }))
const PLAN: NextTermPlan = {
  ...EMPTY,
  grades: ['1', 'JK', '5', '7'],
  newClasses: [{ classId: 'jk-q', grade: 'JK', subject: 'Quran', section: null, teacherName: 'Ms Q', studentCount: 19, hasAssessments: true }],
  studentsToAdd: [...add('a', '1', 'Art', 'Math'), ...add('b', '1', 'Math', 'Art'), ...add('c', '1', 'Art'), ...add('d', 'JK', 'Junior Kindergarten')],
  coTeachersToAdd: [{ classId: 'jk-k', grade: 'JK', subject: 'Junior Kindergarten', section: null, teacherId: 'h', teacherName: 'Mr H' }],
  teacherChanges: ['4', '5', '6'].map((grade) => ({
    classId: `${grade}-fr`, grade, subject: 'French', section: null, from: { teacherId: 'n', name: 'Ms New' }, current: { teacherId: 'o', name: 'Ms Old' },
  })),
  extraStudents: [
    { ...add('x', 'SK', 'Senior Kindergarten')[0], hasMarks: false },
    { ...add('y', 'SK', 'Senior Kindergarten')[0], hasMarks: false },
    { ...add('z', '2', 'Art')[0], hasMarks: true },
  ],
  onlyInNext: [{ classId: 'o', grade: '8', subject: 'Quran', section: null, teacherName: 'Mr O', studentCount: 1, archivedBefore: true }],
  emptyGradebooks: [{ classId: '1-Art', grade: '1', subject: 'Art', section: null }],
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
    expect(matchingGradesLine(PLAN, blocks, 'Term 1')).toBe('Grade 7 already matches Term 1.')
  })
})

describe('decisions', () => {
  it('asks once about a subject that changed hands in several grades', () => {
    expect(teacherDecisions(PLAN, from, to)).toMatchObject([{
      title: 'French, grades 4 to 6, has a different teacher', body: 'Term 1 has Ms New. Term 2 has Ms Old.',
      keepLabel: 'Keep Ms Old', changeLabel: 'Use Ms New', classIds: ['4-fr', '5-fr', '6-fr'],
    }])
  })
  it('asks about extra students, and only mentions the ones with work there', () => {
    const ask = extraDecisions(PLAN, from, to)
    expect(ask).toHaveLength(1)
    expect(ask[0].title).toBe('2 students are in Senior Kindergarten only in Term 2')
    expect(ask[0].places).toHaveLength(2)
    expect(notesOf(PLAN, from, to).map((n) => n.body)).toEqual([
      'Student z is in Grade 2 Art only in Term 2, with work there already, so they stay.',
      "Mr O, 1 student. Its Term 1 class is archived. It stays as it is; if you don't need it, delete it from Classes.",
    ])
  })
  it('can still take a student out of the classes where they have no work', () => {
    const places = add('q', '3', 'Art', 'Math').map((p, i) => ({ ...p, hasMarks: i === 0 }))
    const plan = { ...EMPTY, extraStudents: places }
    expect(extraDecisions(plan, from, to)[0].places).toEqual([{ classId: '3-Math', studentId: 'q' }])
    expect(notesOf(plan, from, to)[0].body).toContain('Grade 3 Art')
  })
  it('names the section where a grade has two of a subject, and leaves a change of section alone', () => {
    const plan = { ...EMPTY, movedStudents: add('m', '4', 'Math').map((p) => ({ ...p, section: 'Mr B' })) }
    expect(notesOf(plan, from, to)[0].body).toBe('Student m is in Grade 4 Math (Mr B) in Term 2, another section than in Term 1, so they stay there.')
  })
  it('asks about a class with no teacher in words that make sense', () => {
    const plan = { ...EMPTY, teacherChanges: [{ ...PLAN.teacherChanges[0], current: { teacherId: null, name: 'No teacher' } }] }
    expect(teacherDecisions(plan, from, to)[0]).toMatchObject({ body: 'Term 1 has Ms New. Term 2 has no teacher.', keepLabel: 'Leave it without one' })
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
      change: new Set([teacherDecisions(PLAN, from, to)[0].key, extraDecisions(PLAN, from, to)[0].key]),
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
    const onlyMarksbook = { ...EMPTY, emptyGradebooks: PLAN.emptyGradebooks }
    expect(totalRows(totalsOf(preview(onlyMarksbook), { ...START_CHOICE, copyAssessments: true }), onlyMarksbook)).toEqual([{ key: 'gradebooks', n: 1, label: 'gradebook gets assessments' }])
    expect(hasChanges(totalsOf(preview(EMPTY), { ...START_CHOICE, copyAssessments: true }))).toBe(false)
    expect(totalRows(totalsOf(preview(EMPTY), START_CHOICE), EMPTY)).toEqual([])
    expect(totalRows(totalsOf(preview(PLAN), { ...START_CHOICE, off: new Set(['c:jk-q']) }), PLAN).map((r) => [r.key, r.n])).toEqual([['classes', 0], ['students', 4], ['coTeachers', 1]])
    expect(buildRequest({ from, to: null, reason: 'no_next_term', plan: null }, START_CHOICE)).toBeNull()
  })
})

describe('the page', () => {
  it('says what it is showing, truthfully in every case', () => {
    const lead = (plan: NextTermPlan) => viewOf(preview(plan))!.lead
    expect(lead({ ...PLAN, fromCount: 9, toCount: 8 })).toBe("Term 2 already has 8 classes. Here is what's different from Term 1. Nothing changes until you press Prepare Term 2, and Term 1 stays as it is.")
    expect(lead({ ...PLAN, fromCount: 9 })).toContain("Term 2 has no classes yet. These are Term 1's")
    expect(lead({ ...EMPTY, fromCount: 9, toCount: 9 })).toBe('Term 2 already has every class, student and teacher Term 1 has.')
    expect(lead(EMPTY)).toBe('Term 1 has no classes yet, so there is nothing to copy.')
    expect(viewOf({ from, to: null, reason: 'no_next_term', plan: null })).toBeNull()
    expect(nothingToCompare('no_next_term').title).toBe('There is no next term yet')
  })
  it('knows whether the term has started and who sees it', () => {
    expect(termsLine(from, to, '2026-12-29')).toBe('From Term 1 · starts February 1, 2027')
    expect(termsLine(from, to, '2027-02-01')).toBe('From Term 1 · started February 1, 2027')
    expect(afterwards(from, to, '2026-12-29')).toMatchObject({ title: 'Teachers still see Term 1', body: expect.stringContaining('On February 1, 2027, set Term 2 to Active') })
    expect(afterwards(from, to, '2027-02-03').body).toContain("When you're ready, set Term 2 to Active")
    expect(afterwards(from, { ...to, isActive: true }, '2027-02-03').title).toBe('Teachers see these classes now')
    // Preparing Term 3 while Term 1 is active: never say Term 2 is what people see.
    const waiting = { ...from, isActive: false }
    expect(afterwards(waiting, to, '2026-12-29').title).toBe("Term 2 isn't active yet")
    expect(viewOf({ ...preview(PLAN), from: waiting })!.audience).toBe("Teachers and parents don't move to Term 2 until you set it to Active.")
    expect(viewOf(preview(PLAN))!.notes.map((n) => n.title)).toEqual([undefined, 'Grade 8 Quran is only in Term 2'])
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

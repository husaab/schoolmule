import { describe, expect, it } from 'vitest'
import type { Course } from '@/services/types/highSchool'
import { byGrade, classCourseLine, classNameFor, courseInput, courseProblem, coursesForGrade, creditWords, draftOf, ownCourse, recipeLine, recipeProblem } from './courses'

const recipe = { classwork: 65, exam: 20, task: 0, literacy: 0, attendance: 15 }
const course = (over: Partial<Course> = {}): Course => ({
  courseId: 'k1', code: 'MTH1W', title: 'Mathematics, Grade 9', grade: '9', typeLabel: 'De-streamed', subjectArea: 'math', subjectLabel: 'Mathematics', isMinistry: true,
  creditValue: 1, hours: 110, online: false, recipe, archived: false, classes: 0, taken: false, ministryRecipe: true, ...over,
})

describe('how a mark is made up', () => {
  it('is said in a line, without the parts it has not', () => {
    expect(recipeLine(recipe)).toBe('65% classwork, 20% exam, 15% attendance')
  })
  it('must add up to 100 and have classwork', () => {
    expect(recipeProblem(recipe)).toBeNull()
    expect(recipeProblem({ ...recipe, exam: 25 })).toBe('The parts add up to 105%. They must add up to 100%.')
    expect(recipeProblem({ classwork: 0, exam: 100, task: 0, literacy: 0, attendance: 0 })).toBe('Classwork must count for something.')
    expect(recipeProblem({ ...recipe, exam: Number('x') })).toBe('Each part is a percent from 0 to 100.')
    // 33.33 + 33.33 + 33.34 is 100, whatever the computer's sum says.
    expect(recipeProblem({ classwork: 33.33, exam: 33.33, task: 33.34, literacy: 0, attendance: 0 })).toBeNull()
  })
})

describe('a course in words', () => {
  it('names a class without saying the grade twice', () => {
    expect(classNameFor(course())).toBe('Mathematics (MTH1W)')
    expect(classNameFor(course({ code: 'ENG2D', title: 'English' }))).toBe('English (ENG2D)')
  })
  it('says its credit and how long it runs', () => {
    expect([0, 0.5, 1, 2].map(creditWords)).toEqual(['No credit', 'Half a credit', '1 credit', '2 credits'])
    expect(classCourseLine({ courseId: 'k', code: 'ENG2D', title: 'English', creditValue: 1, span: 'full_year' })).toBe('ENG2D English · 1 credit · The whole year')
  })
  it('offers a class the courses of its grade, and the archived one it has', () => {
    const list = [course(), course({ courseId: 'k2', code: 'OLD1', archived: true }), course({ courseId: 'k3', grade: '10' })]
    expect(coursesForGrade(list, '9').map((c) => c.courseId)).toEqual(['k1'])
    expect(coursesForGrade(list, '9', 'k2').map((c) => c.courseId)).toEqual(['k1', 'k2'])
    expect(byGrade(list).map((g) => [g.grade, g.courses.length])).toEqual([['9', 2], ['10', 1]])
  })
})

describe('the course form', () => {
  it('sends back what it was given', () => {
    const { courseId, typeLabel, subjectLabel, isMinistry, archived, classes, taken, ministryRecipe, ...rest } = course() // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(courseInput(draftOf(course()))).toEqual(rest)
  })
  it('says what is missing, one thing at a time', () => {
    const d = { ...ownCourse(), recipe: draftOf(course()).recipe }
    expect(courseProblem(d)).toMatch(/course code/)
    expect(courseProblem({ ...d, code: 'isl9' })).toBe('Give the course a name.')
    expect(courseProblem({ ...d, code: 'isl9', title: 'Islamic Studies' })).toBe('Choose the grade of the course.')
    expect(courseProblem({ ...d, code: 'isl9', title: 'Islamic Studies', grade: '9', hours: '1.5' })).toBe('Hours are a whole number.')
    expect(courseProblem({ ...d, code: 'isl9', title: 'Islamic Studies', grade: '9' })).toBeNull()
    expect(courseInput({ ...d, code: ' isl9 ', title: 'Islamic Studies', grade: '9' })).toMatchObject({ code: 'ISL9', hours: null })
  })
})

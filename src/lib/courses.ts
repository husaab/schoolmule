// src/lib/courses.ts
// High school courses: what the Courses page and the class forms say about one
// (the app copies this file). The server has the last word on every rule
// (backend: services/secondary/courses.js and recipe.js).

import type { ClassCourse, Course, CourseInput, CoursePart, CourseRecipe, CourseSpan, MinistryCourse, SecondaryGrade } from '@/services/types/highSchool'

/** In the order the gradebook shows them. */
export const COURSE_PARTS: readonly { part: CoursePart; label: string; short: string }[] = [
  { part: 'classwork', label: 'Classwork', short: 'classwork' },
  { part: 'literacy', label: 'Financial literacy modules', short: 'financial literacy' },
  { part: 'task', label: 'Culminating task', short: 'task' },
  { part: 'exam', label: 'Final exam', short: 'exam' },
  { part: 'attendance', label: 'Attendance and participation', short: 'attendance' },
]

const round = (n: number) => Math.round(n * 100) / 100
export const recipeTotal = (recipe: CourseRecipe): number => round(COURSE_PARTS.reduce((sum, p) => sum + (Number(recipe[p.part]) || 0), 0))

/** "65% classwork, 20% exam, 15% attendance" */
export const recipeLine = (recipe: CourseRecipe): string =>
  COURSE_PARTS.filter((p) => recipe[p.part] > 0).map((p) => `${round(recipe[p.part])}% ${p.short}`).join(', ')

export const recipeProblem = (recipe: CourseRecipe): string | null => {
  if (COURSE_PARTS.some((p) => !(recipe[p.part] >= 0 && recipe[p.part] <= 100))) return 'Each part is a percent from 0 to 100.'
  const total = recipeTotal(recipe)
  if (total !== 100) return `The parts add up to ${total}%. They must add up to 100%.`
  return recipe.classwork > 0 ? null : 'Classwork must count for something.'
}

export const sameRecipe = (a: CourseRecipe, b: CourseRecipe): boolean => COURSE_PARTS.every((p) => round(a[p.part]) === round(b[p.part]))

/** "1 credit", "Half a credit", "No credit". */
export const creditWords = (value: number): string =>
  value === 0 ? 'No credit' : value === 0.5 ? 'Half a credit' : `${value} credit${value === 1 ? '' : 's'}`

/** A Ministry title without the grade it may end in: a class already says its grade. */
const plainTitle = (title: string) => title.replace(/,? Grade \d+$/, '')
/** The name a class of a course starts with: "English (ENG2D)". */
export const classNameFor = (course: Pick<Course, 'code' | 'title'>): string => `${plainTitle(course.title)} (${course.code})`

export const SPANS: readonly { id: CourseSpan; label: string }[] = [
  { id: 'semester', label: 'One semester' },
  { id: 'full_year', label: 'The whole year' },
]
export const spanLabel = (span: CourseSpan): string => SPANS.find((s) => s.id === span)?.label ?? ''

/** "ENG2D English · 1 credit · One semester" */
export const classCourseLine = (c: ClassCourse): string => `${c.code} ${plainTitle(c.title)} · ${creditWords(Number(c.creditValue))} · ${spanLabel(c.span)}`

/** What a class may be given: the courses of its grade still offered, and the one it has. */
export const coursesForGrade = (courses: readonly Course[], grade: string, current?: string | null): Course[] =>
  courses.filter((c) => c.grade === grade && (!c.archived || c.courseId === current))

// ── The form ──

/** Numbers stay as typed until the form is sent. */
export interface CourseDraft {
  courseId: string | null
  isMinistry: boolean
  code: string
  title: string
  grade: SecondaryGrade | ''
  subjectArea: string
  creditValue: number
  hours: string
  online: boolean
  recipe: Record<CoursePart, string>
}

export const typedRecipe = (recipe: CourseRecipe): CourseDraft['recipe'] =>
  Object.fromEntries(COURSE_PARTS.map((p) => [p.part, recipe[p.part] ? String(round(recipe[p.part])) : ''])) as CourseDraft['recipe']
export const readRecipe = (typed: CourseDraft['recipe']): CourseRecipe =>
  Object.fromEntries(COURSE_PARTS.map((p) => [p.part, typed[p.part].trim() === '' ? 0 : Number(typed[p.part])])) as CourseRecipe

const NO_RECIPE: CourseRecipe = { classwork: 0, exam: 0, task: 0, literacy: 0, attendance: 0 }
export const ownCourse = (): CourseDraft => ({
  courseId: null, isMinistry: false, code: '', title: '', grade: '', subjectArea: 'other', creditValue: 0, hours: '', online: false, recipe: typedRecipe(NO_RECIPE),
})
export const fromMinistry = (c: MinistryCourse): CourseDraft => ({
  courseId: null, isMinistry: true, code: c.code, title: c.title, grade: c.grade ?? '', subjectArea: c.subjectArea, creditValue: c.creditValue,
  hours: c.hours == null ? '' : String(c.hours), online: false, recipe: typedRecipe(c.recipe),
})
export const draftOf = (c: Course): CourseDraft => ({
  courseId: c.courseId, isMinistry: c.isMinistry, code: c.code, title: c.title, grade: c.grade, subjectArea: c.subjectArea, creditValue: c.creditValue,
  hours: c.hours == null ? '' : String(c.hours), online: c.online, recipe: typedRecipe(c.recipe),
})

/** What is wrong with the form, or null when it can be sent. */
export const courseProblem = (d: CourseDraft): string | null => {
  if (!/^[A-Z0-9][A-Z0-9 ./-]{1,11}$/i.test(d.code.trim())) return 'A course code has 2 to 12 letters and numbers.'
  if (!d.title.trim()) return 'Give the course a name.'
  if (!d.grade) return 'Choose the grade of the course.'
  if (d.hours.trim() && !/^[1-9]\d{0,2}$/.test(d.hours.trim())) return 'Hours are a whole number.'
  return recipeProblem(readRecipe(d.recipe))
}

export const courseInput = (d: CourseDraft): CourseInput => ({
  code: d.code.trim().toUpperCase(), title: d.title.trim(), grade: d.grade as SecondaryGrade, subjectArea: d.subjectArea, creditValue: d.creditValue,
  hours: d.hours.trim() ? Number(d.hours) : null, online: d.online, recipe: readRecipe(d.recipe),
})

/** The courses under their grades, lowest first. */
export const byGrade = (courses: readonly Course[]): { grade: SecondaryGrade; courses: Course[] }[] =>
  (['9', '10', '11', '12'] as const).map((grade) => ({ grade, courses: courses.filter((c) => c.grade === grade) })).filter((g) => g.courses.length > 0)

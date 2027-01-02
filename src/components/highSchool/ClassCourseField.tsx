'use client'
// The course a class in Grades 9 to 12 teaches, and whether it runs for one
// semester or the whole year. A class without one is an ordinary class.

import Link from 'next/link'
import { Field, selectClass } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import { useAccess } from '@/hooks/useAccess'
import { SPANS, coursesForGrade, recipeLine } from '@/lib/courses'
import type { Course, CourseSpan } from '@/services/types/highSchool'

export interface ClassCourseChoice {
  courseId: string | null
  span: CourseSpan
}

interface ClassCourseFieldProps {
  id: string
  grade: string | number
  courses: Course[] | null
  failed: boolean
  value: ClassCourseChoice
  onChange: (choice: ClassCourseChoice, course: Course | null) => void
  /** The course the class already has: offered even when it was archived since. */
  currentId?: string | null
}

const COURSES_PAGE = '/admin-panel/courses'

export default function ClassCourseField({ id, grade, courses, failed, value, onChange, currentId }: ClassCourseFieldProps) {
  const { canOpen } = useAccess()
  const choices = coursesForGrade(courses ?? [], String(grade), currentId)
  const picked = choices.find((c) => c.courseId === value.courseId) ?? null
  const hint = failed
    ? 'The courses couldn’t be loaded. Close this and try again.'
    : !courses
      ? 'Loading the courses…'
      : choices.length === 0
        ? <>No Grade {grade} courses yet.{' '}{canOpen(COURSES_PAGE) ? <Link href={COURSES_PAGE} className="font-medium text-accent hover:text-accent-strong">Add one in Courses</Link> : 'The office adds them in Courses.'}</>
        : picked
          ? `The mark is ${recipeLine(picked.recipe)}.`
          : 'Without a course, its marks don’t count toward credits or a transcript.'
  return (
    <>
      <Field label="Course" htmlFor={id} hint={hint}>
        <select
          id={id}
          value={picked?.courseId ?? ''}
          disabled={!courses}
          onChange={(e) => {
            const course = choices.find((c) => c.courseId === e.target.value) ?? null
            onChange({ ...value, courseId: course?.courseId ?? null }, course)
          }}
          className={selectClass}
        >
          <option value="">No course</option>
          {choices.map((c) => <option key={c.courseId} value={c.courseId}>{c.code} · {c.title}</option>)}
        </select>
      </Field>
      {picked && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">How long it runs</p>
          <Segmented label="How long it runs" options={SPANS} value={value.span} onChange={(span) => onChange({ ...value, span }, picked)} className="w-full sm:w-auto" />
          {value.span === 'full_year' && <p className="mt-1.5 text-xs text-slate-500">It is one class all year, with one final mark. It moves into each new term by itself.</p>}
        </div>
      )}
    </>
  )
}

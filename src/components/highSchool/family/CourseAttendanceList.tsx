// Classes missed in each high school course, on the parent's Attendance page:
// a high school takes attendance class by class.

import { missedWords } from '@/lib/highSchoolRecord'
import type { CourseAttendance } from '@/services/types/highSchool'

export default function CourseAttendanceList({ courses }: { courses: CourseAttendance[] }) {
  return (
    <section>
      <h4 className="mb-3 text-base font-semibold text-slate-900">By course</h4>
      <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200/70 bg-white shadow-sm">
        {courses.map((c) => (
          <li key={c.classId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
            <span className="font-medium text-slate-900">{c.code && <span className="mr-2">{c.code}</span>}{c.title}</span>
            <span className={c.missed > 0 || c.late > 0 ? 'text-slate-900' : 'text-slate-500'}>{missedWords(c)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

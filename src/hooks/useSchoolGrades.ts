// src/hooks/useSchoolGrades.ts
// The grades this person's school has: JK to 8, and on to its highest grade
// where it switched high school on. Every picker of a grade takes its choices
// from here, so a JK to Grade 8 school never sees a Grade 9.

import { useMemo } from 'react'
import { useUserStore } from '@/store/useUserStore'
import { gradesUpTo } from '@/lib/grades'
import { getGradeOptions } from '@/lib/schoolUtils'

export function useSchoolGrades() {
  const highSchool = useUserStore((s) => s.user?.highSchool ?? null)
  const topGrade = highSchool?.topGrade ?? null
  return useMemo(() => ({
    /** '9' to '12', or null for a school without high school grades. */
    topGrade,
    /** The school may grant Ontario credits today (SchoolMule confirmed it). */
    credits: highSchool?.credits ?? false,
    codes: gradesUpTo(topGrade),
    options: getGradeOptions(topGrade),
  }), [topGrade, highSchool?.credits])
}

// src/hooks/useSchoolGrading.ts
// How this person's school grades, for the school year they are looking at.
// The session carries the active year's; another year is asked for, once.

import { useCallback, useEffect, useState } from 'react'
import { onlineMark, startingGrading, type SchoolGrading } from '@/reportkit/grading'
import { getSchoolGrading } from '@/services/schoolGradingService'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'

// A session from before the Grading page: what every school's families saw then.
const BEFORE = startingGrading('percent')

const kept = new Map<string, SchoolGrading>()

/** After the Grading page saved a year, which later years may read too. */
export const forgetGradings = (): void => kept.clear()

export function useSchoolGrading(): { grading: SchoolGrading; /** false while another year's is on its way. */ ready: boolean } {
  const user = useUserStore((s) => s.user)
  const years = useSchoolYearStore((s) => s.years)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const own = user.schoolGrading ?? BEFORE
  const year = years.find((y) => y.schoolYearId === selectedYearId)
  const other = user.role !== 'STUDENT' && year && !year.isActive ? `${user.school}:${year.schoolYearId}` : null

  const [, redraw] = useState(0)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    if (!other || kept.has(other)) return
    let here = true
    getSchoolGrading().then(
      (g) => {
        kept.set(other, g)
        if (here) redraw((n) => n + 1)
      },
      // The active year's stands in, as it did when there was only one.
      () => here && setFailed(other),
    )
    return () => {
      here = false
    }
  }, [other])

  if (!other) return { grading: own, ready: true }
  const grading = kept.get(other)
  return { grading: grading ?? own, ready: Boolean(grading) || failed === other }
}

/** A percentage as this child's family reads it: the number, the school's letter, or both. */
export function useFamilyMark(grade: string | number | null | undefined): (pct: number | null | undefined) => string {
  const { grading } = useSchoolGrading()
  return useCallback((pct) => onlineMark(pct, grade, grading), [grade, grading])
}

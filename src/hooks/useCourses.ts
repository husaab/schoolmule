// src/hooks/useCourses.ts
// The school's high school courses, read only where a form needs them: null
// until they are here, and for a school or a grade that has none to offer.

import { useEffect, useState } from 'react'
import { getCourses } from '@/services/highSchoolService'
import type { Course } from '@/services/types/highSchool'

export function useCourses(wanted: boolean): { courses: Course[] | null; failed: boolean } {
  const [state, setState] = useState<{ courses: Course[] | null; failed: boolean }>({ courses: null, failed: false })
  useEffect(() => {
    if (!wanted) return
    let live = true
    getCourses().then(
      (list) => { if (live) setState({ courses: list.courses, failed: false }) },
      () => { if (live) setState((s) => ({ courses: s.courses, failed: true })) },
    )
    return () => { live = false }
  }, [wanted])
  return state
}

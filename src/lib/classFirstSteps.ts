// src/lib/classFirstSteps.ts
// What a class still needs before a teacher can use it, for the prompt at the
// top of its Stream. Tested in classFirstSteps.test.ts.

import { isJK, isSK } from '@/lib/schoolUtils'

export type FirstStep = 'students' | 'assessment'

interface ClassLike {
  grade: string | number | null
  studentCount: number
}

/**
 * `hasAssessments` is the server's answer; undefined (an older server) says
 * nothing. Kindergarten is marked by skills, so it is never asked for one.
 */
export function classFirstSteps(cls: ClassLike, hasAssessments: boolean | undefined): FirstStep[] {
  return [
    ...(cls.studentCount === 0 ? (['students'] as const) : []),
    ...(hasAssessments === false && !isJK(cls.grade) && !isSK(cls.grade) ? (['assessment'] as const) : []),
  ]
}

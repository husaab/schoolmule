// src/lib/grades.ts
// The grades SchoolMule knows, lowest first. Every other list of grades is
// made from these (the backend's twin is utils/gradeRank.js). Grades 9 to 12
// are only for a school that switched high school on: a signed-in page asks
// useSchoolGrades() which ones its school has, never these lists directly.

export const ELEMENTARY_GRADES = ['JK', 'SK', '1', '2', '3', '4', '5', '6', '7', '8'] as const
export const SECONDARY_GRADES = ['9', '10', '11', '12'] as const
export const ALL_GRADES = [...ELEMENTARY_GRADES, ...SECONDARY_GRADES] as const

export type SecondaryGrade = (typeof SECONDARY_GRADES)[number]
export type AnyGrade = (typeof ALL_GRADES)[number]

/** JK is -1, SK is 0, '1' to '12' are their number, anything else is null. */
export const gradeRank = (grade: string | number | null | undefined): number | null => {
  if (grade === 'JK') return -1
  if (grade === 'SK') return 0
  return grade != null && /^(?:[1-9]|1[0-2])$/.test(String(grade)) ? Number(grade) : null
}

export const isSecondaryGrade = (grade: string | number | null | undefined): boolean => (SECONDARY_GRADES as readonly string[]).includes(String(grade))

/** The grades of a school whose highest is `topGrade` (null: no high school, so JK to 8). */
export const gradesUpTo = (topGrade: string | null | undefined): AnyGrade[] => {
  const top = gradeRank(topGrade) ?? 8
  return ALL_GRADES.filter((g) => (gradeRank(g) as number) <= Math.max(top, 8))
}

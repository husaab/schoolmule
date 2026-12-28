// The grade chips above a list of students (Students, General Attendance):
// "All grades" and the grades somebody in the list is in, kindergarten first.

import { getGradeDisplayName, getGradeNumericValue, type GradeValue } from '@/lib/schoolUtils'

export interface GradeChip {
  /** '' is every grade; otherwise what the `grade` URL filter holds. */
  value: string
  label: string
  /** Read out instead of the short label. */
  name?: string
}

/** "Gr 5", "JK". */
export const shortGrade = (grade: GradeValue | string): string => (/^\d/.test(String(grade)) ? `Gr ${grade}` : String(grade))

/** `keep` is the grade being filtered on: its chip stays even with nobody left in it. */
export function gradeChips(students: readonly { grade: GradeValue | null | undefined }[], keep = ''): GradeChip[] {
  const grades = new Map<string, GradeValue>()
  for (const { grade } of students) if (grade !== null && grade !== undefined) grades.set(String(grade), grade)
  if (keep && !grades.has(keep)) grades.set(keep, keep as GradeValue)
  return [
    { value: '', label: 'All grades' },
    ...[...grades.values()]
      .sort((a, b) => getGradeNumericValue(a) - getGradeNumericValue(b))
      .map((grade) => ({ value: String(grade), label: shortGrade(grade), name: getGradeDisplayName(grade) })),
  ]
}

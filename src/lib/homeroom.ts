// Assigning one homeroom teacher to many students (Students → Assign homeroom):
// who changes, and what the window says about it. Shared with the app.

export interface HomeroomStudent {
  studentId: string
  name: string
  homeroomTeacherId: string | null
  homeroomTeacherName?: string | null
}

/** The picker's value for "No homeroom" ('' is nothing chosen yet). */
export const NO_HOMEROOM = 'none'

export interface HomeroomPlan<T> {
  /** They have another homeroom teacher, who is replaced (or taken away). */
  replaced: T[]
  /** They have none and get one. */
  added: T[]
  /** They already have it that way. */
  same: T[]
  /** How many change. */
  count: number
}

const byName = (a: HomeroomStudent, b: HomeroomStudent) => a.name.localeCompare(b.name)

/** What choosing `to` (a teacher's id, or NO_HOMEROOM) does to these students. */
export function homeroomPlan<T extends HomeroomStudent>(students: readonly T[], to: string): HomeroomPlan<T> {
  const next = to === NO_HOMEROOM ? null : to
  const change = to ? students.filter((s) => (s.homeroomTeacherId ?? null) !== next) : []
  const replaced = change.filter((s) => s.homeroomTeacherId).sort(byName)
  const added = change.filter((s) => !s.homeroomTeacherId)
  return { replaced, added, same: to ? students.filter((s) => !change.includes(s)) : [], count: change.length }
}

export const studentCount = (n: number): string => `${n} ${n === 1 ? 'student' : 'students'}`

/** The save button: "Assign 12, replacing 2". */
export function homeroomAction(plan: HomeroomPlan<unknown>, to: string): string {
  if (!to || plan.count === 0) return 'Assign'
  if (to === NO_HOMEROOM) return `Remove from ${studentCount(plan.count)}`
  return plan.replaced.length ? `Assign ${plan.count}, replacing ${plan.replaced.length}` : `Assign ${studentCount(plan.count)}`
}

export const replacedHeading = (n: number, to: string): string =>
  to === NO_HOMEROOM
    ? `${studentCount(n)} will have no homeroom teacher`
    : `${n} already ${n === 1 ? 'has' : 'have'} a homeroom teacher, who will be replaced`

export const homeroomSaved = (count: number, to: string, teacher: string): string =>
  to === NO_HOMEROOM ? `Homeroom removed for ${studentCount(count)}` : `${studentCount(count)} now in ${teacher}'s homeroom`

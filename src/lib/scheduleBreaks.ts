// The breaks one column of a timetable shows on one day.
//
// A school can stagger its breaks: the same 10:40 slot is "Nutrition Break"
// for kindergarten and "Recess" for grades 1 to 8, each a block of its own.
// A column only shows the breaks of the classes it covers (a class's own; the
// classes a teacher teaches that day; the classes in a room's periods), and
// breaks at the same time become one strip, so two labels are never drawn on
// top of each other.
//
// Copied as-is by the app (schoolmule-mobile/src/lib/scheduleBreaks.ts).

import type { FixedBlock } from '@/services/types/schedulePlanner'

type BreakBlock = Pick<FixedBlock, 'classGroupIds' | 'label' | 'dayOfWeek' | 'startMin' | 'endMin'>

export interface ColumnBreak {
  startMin: number
  endMin: number
  /** "Recess", or "Lunch Break / Recess" when the column's classes call the slot different things. */
  label: string
  /**
   * Some of the column's classes keep going through it (a teacher who has
   * another class then): context, drawn faintly. False when every class in
   * the column, or the whole school, breaks.
   */
  subtle: boolean
  /** Which class takes which break, for a tooltip; null for a whole-school break. */
  detail: string | null
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

/** The class groups of some periods, once each. */
export const groupIdsOf = (sessions: { classGroupId?: string | null }[]): string[] => [
  ...new Set(sessions.map((s) => s.classGroupId).filter((id): id is string => Boolean(id))),
]

/**
 * @param blocks    the schedule's breaks, any day
 * @param day       ISO weekday of the column
 * @param groupIds  the class groups the column covers that day; none means
 *                  only whole-school breaks
 * @param groupName names a class group for the tooltip
 * @returns one break per time slot, longest first, so a shorter break that
 *          sits inside a longer one is drawn on top of it
 */
export const breaksForColumn = (
  blocks: BreakBlock[],
  day: number,
  groupIds: readonly string[],
  groupName?: (id: string) => string | null | undefined
): ColumnBreak[] => {
  const column = new Set(groupIds)
  const slots = new Map<string, BreakBlock[]>()
  for (const b of blocks) {
    if (b.dayOfWeek !== day) continue
    if (b.classGroupIds.length > 0 && !b.classGroupIds.some((id) => column.has(id))) continue
    const key = `${b.startMin}-${b.endMin}`
    slots.set(key, [...(slots.get(key) ?? []), b])
  }

  const breaks = [...slots.values()].map((slot): ColumnBreak => {
    const wholeSchool = slot.some((b) => b.classGroupIds.length === 0)
    const covered = new Set(slot.flatMap((b) => b.classGroupIds.filter((id) => column.has(id))))
    const labels = [...new Set(slot.map((b) => b.label.trim()))].sort(byName)
    return {
      startMin: slot[0].startMin,
      endMin: slot[0].endMin,
      label: labels.join(' / '),
      subtle: !wholeSchool && groupIds.some((id) => !covered.has(id)),
      detail: wholeSchool ? null : describe(slot, column, labels, groupName),
    }
  })

  return breaks.sort((a, b) => b.endMin - b.startMin - (a.endMin - a.startMin) || a.startMin - b.startMin)
}

// "Recess: Grade 1, Grade 2 · Lunch Break: Grade 4/5", naming only the
// column's classes. Null when a class has no name to give.
const describe = (
  slot: BreakBlock[],
  column: Set<string>,
  labels: string[],
  groupName?: (id: string) => string | null | undefined
): string | null => {
  if (!groupName) return null
  const parts: string[] = []
  for (const label of labels) {
    const ids = new Set(
      slot.filter((b) => b.label.trim() === label).flatMap((b) => b.classGroupIds.filter((id) => column.has(id)))
    )
    const names = [...ids].map((id) => groupName(id))
    if (names.some((n) => !n)) return null
    parts.push(`${label}: ${(names as string[]).sort(byName).join(', ')}`)
  }
  return parts.join(' · ')
}

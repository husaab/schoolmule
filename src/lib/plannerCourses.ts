// Combined and split courses in the Schedule Planner. A course's classGroupIds lists every class
// group one session is for (the first is the owning group): more than one is a combined lesson.
// Courses with the same parallelGroup are split lessons that run at the same time, so they need the
// same lessons a week and the same length. Pure: the app copies this file.

import type { ClassGroup, CourseRequirement } from '@/services/types/schedulePlanner'

type GroupsOf = Pick<CourseRequirement, 'classGroupId' | 'classGroupIds'>

/** Every class group a course is for, the owning group first, each once. */
export function courseGroupIds(course: GroupsOf): string[] {
  return [...new Set([course.classGroupId, ...(course.classGroupIds ?? [])])]
}

/** The other class groups a combined course is also for; with `classGroups`, only those that still exist
 * (a deleted group can leave its id behind on another group's course). */
export function alsoFor(course: GroupsOf, classGroups?: ClassGroup[]): string[] {
  const others = courseGroupIds(course).slice(1)
  return classGroups ? others.filter((id) => classGroups.some((g) => g.classGroupId === id)) : others
}

/** The group owns a lesson that other classes share (deleting it takes the lesson from them too). */
export const sharesLessons = (groupId: string, classGroups: ClassGroup[]): boolean =>
  (classGroups.find((g) => g.classGroupId === groupId)?.courses ?? []).some((c) => alsoFor(c, classGroups).length > 0)

/** Every course once, in the planner's group order. */
function allCourses(classGroups: ClassGroup[]): CourseRequirement[] {
  const seen = new Set<string>()
  return classGroups.flatMap((g) => g.courses ?? []).filter((c) => !seen.has(c.courseId) && seen.add(c.courseId))
}

export interface CourseRow {
  course: CourseRequirement
  /** The group that owns it; another group's id for a combined course shown here too. */
  ownerId: string
}

/** A group's own courses, then the combined courses other groups share with it. */
export function coursesFor(groupId: string, classGroups: ClassGroup[]): CourseRow[] {
  const own = (classGroups.find((g) => g.classGroupId === groupId)?.courses ?? []).map((course) => ({ course, ownerId: groupId }))
  const ownIds = new Set(own.map((r) => r.course.courseId))
  const shared = allCourses(classGroups)
    .filter((c) => !ownIds.has(c.courseId) && c.classGroupId !== groupId && courseGroupIds(c).includes(groupId))
    .map((course) => ({ course, ownerId: course.classGroupId }))
  return [...own, ...shared]
}

const key = (name: string) => name.trim().toLowerCase()

/** The split groups in the planner, by name, once each. */
export function splitGroupNames(classGroups: ClassGroup[]): string[] {
  const byKey = new Map<string, string>()
  for (const c of allCourses(classGroups)) {
    const name = c.parallelGroup?.trim()
    if (name && !byKey.has(key(name))) byKey.set(key(name), name)
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

/** The courses in a split group (the name's case and spaces ignored), leaving one course out. */
export function splitGroupMembers(name: string, classGroups: ClassGroup[], exceptCourseId?: string | null): CourseRequirement[] {
  const k = key(name)
  return allCourses(classGroups).filter((c) => c.courseId !== exceptCourseId && !!c.parallelGroup && key(c.parallelGroup) === k)
}

/** A typed split group name: an existing group's own spelling when it matches one, else the name trimmed. */
export function splitGroupName(typed: string, classGroups: ClassGroup[]): string | null {
  const name = typed.trim()
  if (!name) return null
  return splitGroupNames(classGroups).find((n) => key(n) === key(name)) ?? name
}

export interface SplitDraft {
  /** The course being edited, or null for a new one. */
  courseId: string | null
  name: string
  sessionsPerWeek: number
  /** Its length, with the school's lesson length filled in. */
  minutes: number
  parallelGroup: string | null
}

/** Why a course can't join its split group, in plain words, or null. */
export function splitGroupProblem(draft: SplitDraft, classGroups: ClassGroup[], defaultMinutes: number): string | null {
  if (!draft.parallelGroup?.trim()) return null
  const groupName = (id: string) => classGroups.find((g) => g.classGroupId === id)?.name ?? 'another class'
  for (const other of splitGroupMembers(draft.parallelGroup, classGroups, draft.courseId)) {
    const minutes = other.durationMinutes ?? defaultMinutes
    if (other.sessionsPerWeek !== draft.sessionsPerWeek || minutes !== draft.minutes) {
      return (
        'Lessons at the same time need the same lessons a week and the same length. ' +
        `${other.name} for ${groupName(other.classGroupId)} is ${other.sessionsPerWeek} a week, ${minutes} minutes each.`
      )
    }
  }
  return null
}

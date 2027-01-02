// A combined lesson is one course taught to several classes together (Grade 1
// and Grade 2 have Gym together). /school-schedule sends it once per class, so
// each class's timetable has it: every copy has the same lessonId, its own
// sessionId and that class as classGroupId / classGroupName, and all of them
// carry the lesson's classGroupIds and classGroupNames.
//
// The class views draw each copy. Anything about a teacher or a room (their
// columns, who is in class now, how many periods there are) takes the lesson
// once. A row published before combined lessons has no lessonId: it is a
// lesson of its own, as before.
//
// Pure: the app copies this file (schoolmule-mobile/src/lib/combinedLessons.ts).

import type { PublishedSession } from '@/services/types/schedulePlanner'
import { listText } from './timetable/text'

type LessonRow = Pick<PublishedSession, 'sessionId' | 'lessonId'>
type ClassRow = Pick<PublishedSession, 'classGroupId' | 'classGroupName' | 'classGroupIds' | 'classGroupNames'>

/** The lesson a row shows: its lessonId, else the row itself. */
export const lessonKey = (s: LessonRow): string => s.lessonId || s.sessionId

/**
 * One row for each lesson, the first one of each, in the order given. Run it
 * after the filters: a Grade 2 filter keeps the Grade 2 copy, so the lesson
 * still shows for its teacher.
 */
export const uniqueLessons = <T extends LessonRow>(sessions: T[]): T[] => {
  const seen = new Set<string>()
  return sessions.filter((s) => {
    const key = lessonKey(s)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Every class the lesson is for, by name: the stored list for a combined lesson, else the row's own class. */
export const lessonClasses = (s: ClassRow): string[] => {
  const names = (s.classGroupNames ?? []).filter(Boolean)
  return names.length > 1 ? names : [s.classGroupName]
}

/** Every class the lesson is for, by id (for its breaks). */
export const lessonClassIds = (s: ClassRow): string[] => {
  const ids = (s.classGroupIds ?? []).filter(Boolean)
  if (ids.length > 1) return ids
  return s.classGroupId ? [s.classGroupId] : []
}

/** "Grade 1 and Grade 2" for a combined lesson, else its class. */
export const lessonClassesText = (s: ClassRow): string => listText(lessonClasses(s))

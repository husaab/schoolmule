import { describe, expect, it } from 'vitest'
import type { PublishedSession } from '@/services/types/schedulePlanner'
import { lessonClassIds, lessonClasses, lessonClassesText, lessonKey, uniqueLessons } from './combinedLessons'

const row = (over: Partial<PublishedSession>): PublishedSession => ({
  sessionId: 's1',
  scheduleId: 'sched',
  classGroupId: 'g1',
  classGroupName: 'Grade 1',
  courseName: 'Gym',
  teacherName: 'Test Teacher',
  roomName: 'Gym Hall',
  dayOfWeek: 1,
  startMin: 540,
  endMin: 585,
  ...over,
})

// Gym for Grade 1 and Grade 2 together, as /school-schedule sends it: one row per class.
const gymGrade1 = row({
  sessionId: 'gym',
  lessonId: 'gym',
  classGroupIds: ['g1', 'g2'],
  classGroupNames: ['Grade 1', 'Grade 2'],
})
const gymGrade2 = row({
  sessionId: 'gym:g2',
  lessonId: 'gym',
  classGroupId: 'g2',
  classGroupName: 'Grade 2',
  classGroupIds: ['g1', 'g2'],
  classGroupNames: ['Grade 1', 'Grade 2'],
})
// Published before combined lessons: no lessonId, no class lists.
const legacyMath = row({ sessionId: 'math', courseName: 'Math', startMin: 600, endMin: 645 })
const legacyArt = row({ sessionId: 'art', courseName: 'Art', startMin: 600, endMin: 645 })

describe('lessonKey', () => {
  it('is the lesson every copy shares, else the row itself', () => {
    expect(lessonKey(gymGrade1)).toBe('gym')
    expect(lessonKey(gymGrade2)).toBe('gym')
    expect(lessonKey(legacyMath)).toBe('math')
  })
})

describe('uniqueLessons', () => {
  it('keeps one row for a combined lesson, the first one, in order', () => {
    expect(uniqueLessons([gymGrade1, legacyMath, gymGrade2])).toEqual([gymGrade1, legacyMath])
  })

  it('keeps the copy a filter left, so a Grade 2 filter still has the lesson', () => {
    expect(uniqueLessons([gymGrade2])).toEqual([gymGrade2])
  })

  it('leaves rows published before combined lessons alone, even two at the same time', () => {
    expect(uniqueLessons([legacyMath, legacyArt])).toEqual([legacyMath, legacyArt])
  })

  it('has nothing to do with nothing', () => {
    expect(uniqueLessons([])).toEqual([])
  })
})

describe('lessonClasses', () => {
  it('names every class of a combined lesson, from any of its copies', () => {
    expect(lessonClasses(gymGrade1)).toEqual(['Grade 1', 'Grade 2'])
    expect(lessonClasses(gymGrade2)).toEqual(['Grade 1', 'Grade 2'])
    expect(lessonClassesText(gymGrade2)).toBe('Grade 1 and Grade 2')
    expect(lessonClassIds(gymGrade2)).toEqual(['g1', 'g2'])
  })

  it('is the row\'s own class for a lesson of one class, old or new', () => {
    expect(lessonClasses(legacyMath)).toEqual(['Grade 1'])
    expect(lessonClassesText(legacyMath)).toBe('Grade 1')
    expect(lessonClassIds(legacyMath)).toEqual(['g1'])
    const single = row({ lessonId: 's1', classGroupIds: ['g1'], classGroupNames: ['Grade 1'] })
    expect(lessonClasses(single)).toEqual(['Grade 1'])
    expect(lessonClassIds(single)).toEqual(['g1'])
  })

  it('has no class id for a row without one', () => {
    expect(lessonClassIds(row({ classGroupId: null }))).toEqual([])
  })
})

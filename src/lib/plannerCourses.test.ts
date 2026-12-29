import { describe, expect, it } from 'vitest'
import {
  alsoFor, courseGroupIds, coursesFor, sharesLessons, splitGroupMembers, splitGroupName, splitGroupNames, splitGroupProblem,
} from './plannerCourses'
import type { ClassGroup, CourseRequirement } from '@/services/types/schedulePlanner'

const course = (over: Partial<CourseRequirement>): CourseRequirement => ({
  courseId: 'c',
  classGroupId: 'g7',
  name: 'Course',
  sessionsPerWeek: 2,
  maxPerDay: 1,
  candidateTeacherIds: [],
  ...over,
})

const groups = (): ClassGroup[] => [
  {
    classGroupId: 'g7', school: 'S', name: 'Grade 7', sortOrder: 0,
    courses: [
      course({ courseId: 'band', name: 'Band', parallelGroup: 'Grade 7 options' }),
      course({ courseId: 'gym78', name: 'Gym', classGroupIds: ['g7', 'g8'] }),
    ],
  },
  {
    classGroupId: 'g8', school: 'S', name: 'Grade 8', sortOrder: 1,
    courses: [course({ courseId: 'choir', classGroupId: 'g8', name: 'Choir', parallelGroup: 'Grade 7 options', durationMinutes: 40 })],
  },
  { classGroupId: 'g9', school: 'S', name: 'Grade 9', sortOrder: 2, courses: [course({ courseId: 'art', classGroupId: 'g9', name: 'Art', parallelGroup: 'Art split' })] },
]

describe('combined courses', () => {
  it('puts the owning group first, once', () => {
    expect(courseGroupIds(course({}))).toEqual(['g7'])
    expect(courseGroupIds(course({ classGroupIds: ['g8', 'g7', 'g8'] }))).toEqual(['g7', 'g8'])
    expect(alsoFor(course({ classGroupIds: ['g7', 'g8', 'g9'] }))).toEqual(['g8', 'g9'])
  })

  it("shows a combined course in every group it is for, marked as another group's", () => {
    const g8 = coursesFor('g8', groups())
    expect(g8.map((r) => [r.course.courseId, r.ownerId])).toEqual([['choir', 'g8'], ['gym78', 'g7']])
    expect(coursesFor('g7', groups()).map((r) => r.course.courseId)).toEqual(['band', 'gym78'])
  })
})

describe('a class group that was deleted', () => {
  it('drops from "Also for" the groups that no longer exist', () => {
    const gone = course({ classGroupIds: ['g7', 'g8', 'g-deleted'] })
    expect(alsoFor(gone, groups())).toEqual(['g8'])
    // Without the list of groups, every id stays.
    expect(alsoFor(gone)).toEqual(['g8', 'g-deleted'])
  })

  it('knows when a group owns a lesson other classes share', () => {
    expect(sharesLessons('g7', groups())).toBe(true)
    expect(sharesLessons('g8', groups())).toBe(false)
    expect(sharesLessons('g9', groups())).toBe(false)
  })
})

describe('split groups', () => {
  it('lists the split groups by name, once each', () => {
    expect(splitGroupNames(groups())).toEqual(['Art split', 'Grade 7 options'])
  })

  it('finds the members of a split group, leaving out the course being edited', () => {
    expect(splitGroupMembers('Grade 7 options', groups()).map((c) => c.courseId)).toEqual(['band', 'choir'])
    expect(splitGroupMembers('grade 7 OPTIONS ', groups(), 'band').map((c) => c.courseId)).toEqual(['choir'])
  })

  it('takes the spelling of a split group that already exists', () => {
    expect(splitGroupName('  grade 7 options ', groups())).toBe('Grade 7 options')
    expect(splitGroupName('  New split  ', groups())).toBe('New split')
    expect(splitGroupName('   ', groups())).toBeNull()
  })

  it('lets a member join when the lessons a week and the length match', () => {
    const draft = { courseId: null, name: 'Drama', sessionsPerWeek: 2, minutes: 40, parallelGroup: 'Grade 7 options' }
    expect(splitGroupProblem(draft, groups(), 40)).toBeNull()
    expect(splitGroupProblem({ ...draft, parallelGroup: null }, groups(), 40)).toBeNull()
    expect(splitGroupProblem({ ...draft, parallelGroup: 'Brand new' }, groups(), 40)).toBeNull()
  })

  it('says which member differs, in plain words', () => {
    const draft = { courseId: null, name: 'Drama', sessionsPerWeek: 3, minutes: 40, parallelGroup: 'Grade 7 options' }
    expect(splitGroupProblem(draft, groups(), 40)).toBe(
      'Lessons at the same time need the same lessons a week and the same length. Band for Grade 7 is 2 a week, 40 minutes each.',
    )
    expect(splitGroupProblem({ ...draft, sessionsPerWeek: 2, minutes: 50 }, groups(), 40)).toMatch(/Band for Grade 7 is 2 a week, 40 minutes each\.$/)
  })

  it("counts a course with no length of its own at the school's lesson length", () => {
    // Band has no length of its own; at a 50-minute school day it is 50 minutes, and Choir's 40 differs.
    const edit = { courseId: 'band', name: 'Band', sessionsPerWeek: 2, minutes: 50, parallelGroup: 'Grade 7 options' }
    expect(splitGroupProblem(edit, groups(), 50)).toMatch(/Choir for Grade 8 is 2 a week, 40 minutes each\.$/)
  })

  it('checks a course against the others in its split group, not against itself', () => {
    const edit = { courseId: 'art', name: 'Art', sessionsPerWeek: 5, minutes: 60, parallelGroup: 'Art split' }
    expect(splitGroupProblem(edit, groups(), 40)).toBeNull()
  })
})

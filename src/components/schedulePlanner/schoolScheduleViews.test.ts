import { describe, expect, it } from 'vitest'
import type { MySchedule, PublishedSession } from '@/services/types/schedulePlanner'
import { uniqueLessons } from '@/lib/combinedLessons'
import { applyFilters, dayColumns, rowsForView, weekColumns, type ScheduleFilters } from './schoolScheduleViews'

const row = (over: Partial<PublishedSession>): PublishedSession => ({
  sessionId: 's1',
  scheduleId: 'sched',
  classGroupId: 'g1',
  classGroupName: 'Grade 1',
  courseName: 'Gym',
  teacherUserId: 'u-test',
  teacherName: 'Test Teacher',
  roomName: 'Gym Hall',
  dayOfWeek: 1,
  startMin: 540,
  endMin: 585,
  ...over,
})

// Gym for Grade 1 and Grade 2 together on Monday, one row per class as /school-schedule sends it.
const combined = { lessonId: 'gym', classGroupIds: ['g1', 'g2'], classGroupNames: ['Grade 1', 'Grade 2'] }
const gymGrade1 = row({ sessionId: 'gym', ...combined })
const gymGrade2 = row({ sessionId: 'gym:g2', classGroupId: 'g2', classGroupName: 'Grade 2', ...combined })
// Published before combined lessons: no lessonId and no class lists.
const mathGrade2 = row({
  sessionId: 'math',
  classGroupId: 'g2',
  classGroupName: 'Grade 2',
  courseName: 'Math',
  teacherUserId: 'u-sample',
  teacherName: 'Sample Teacher',
  roomName: 'Room 4',
  startMin: 600,
  endMin: 645,
})

const schedule = (sessions: PublishedSession[]): MySchedule => ({
  sessions,
  // Grade 2's own recess, at the same time as Gym: it is the teacher's break too.
  fixedBlocks: [{ fixedBlockId: 'b1', classGroupIds: ['g2'], label: 'Recess', dayOfWeek: 1, startMin: 700, endMin: 715 }],
  dayTemplates: [{ dayOfWeek: 1, fillableRanges: [{ startMin: 510, endMin: 900 }] }],
  schedule: { scheduleId: 'sched', name: 'Main timetable', publishedAt: '2026-09-01T12:00:00Z' },
  weekStart: '2026-12-28',
  closures: [],
})

const noFilters: ScheduleFilters = { classes: [], teachers: [], courses: [], query: '', mine: false }
const data = schedule([gymGrade1, gymGrade2, mathGrade2])

const column = (cols: ReturnType<typeof dayColumns>, key: string) => cols.find((c) => c.key === key)
const gymCards = (cols: ReturnType<typeof dayColumns>) =>
  cols.flatMap((c) => c.sessions).filter((s) => s.course === 'Gym')

describe('a combined lesson on the whole-school timetable', () => {
  it('is one card in the teacher view, naming both classes', () => {
    const cols = dayColumns(data, data.sessions, 1, 'teacher', null, false)
    expect(gymCards(cols)).toHaveLength(1)
    expect(column(cols, 'Test Teacher')?.sessions).toEqual([
      expect.objectContaining({ course: 'Gym', lines: ['Grade 1 and Grade 2'], room: 'Gym Hall' }),
    ])
  })

  it('is one card in the room view', () => {
    const cols = dayColumns(data, data.sessions, 1, 'room', null, false)
    expect(gymCards(cols)).toHaveLength(1)
    expect(column(cols, 'Gym Hall')?.sessions[0].lines).toEqual(['Grade 1 and Grade 2', 'Test Teacher'])
  })

  it('is a card in each of its classes in the class view', () => {
    const cols = dayColumns(data, data.sessions, 1, 'class', null, false)
    expect(gymCards(cols)).toHaveLength(2)
    expect(column(cols, 'Grade 1')?.sessions.map((s) => s.course)).toEqual(['Gym'])
    expect(column(cols, 'Grade 2')?.sessions.map((s) => s.course)).toEqual(['Gym', 'Math'])
    // Each class column keeps to its own breaks.
    expect(column(cols, 'Grade 1')?.fixedBlocks).toEqual([])
    expect(column(cols, 'Grade 2')?.fixedBlocks.map((b) => b.label)).toEqual(['Recess'])
  })

  it('still shows for its teacher when only Grade 2 is picked', () => {
    const grade2 = applyFilters(data.sessions, { ...noFilters, classes: ['Grade 2'] }, null)
    const cols = dayColumns(data, grade2, 1, 'teacher', null, false)
    expect(column(cols, 'Test Teacher')?.sessions).toEqual([
      expect.objectContaining({ course: 'Gym', lines: ['Grade 1 and Grade 2'] }),
    ])
  })

  it('takes the breaks of every class it is for in the teacher column', () => {
    const grade1 = applyFilters(data.sessions, { ...noFilters, classes: ['Grade 1'] }, null)
    const cols = dayColumns(data, grade1, 1, 'teacher', null, false)
    expect(column(cols, 'Test Teacher')?.fixedBlocks.map((b) => b.label)).toEqual(['Recess'])
  })

  it('is one card in a teacher\'s or a room\'s week, and in each class\'s week', () => {
    const monday = (cols: ReturnType<typeof weekColumns>) => cols.find((c) => c.key === '1')?.sessions ?? []
    expect(monday(weekColumns(data, data.sessions, 'teacher', 'Test Teacher', null, 1))).toHaveLength(1)
    expect(monday(weekColumns(data, data.sessions, 'room', 'Gym Hall', null, 1))).toHaveLength(1)
    expect(monday(weekColumns(data, data.sessions, 'class', 'Grade 1', null, 1)).map((s) => s.course)).toEqual(['Gym'])
    expect(monday(weekColumns(data, data.sessions, 'class', 'Grade 2', null, 1)).map((s) => s.course)).toEqual(['Gym', 'Math'])
  })

  it('counts once in the number of periods, filtered or not', () => {
    expect(uniqueLessons(data.sessions)).toHaveLength(2)
    expect(uniqueLessons(applyFilters(data.sessions, { ...noFilters, classes: ['Grade 2'] }, null))).toHaveLength(2)
    expect(uniqueLessons(applyFilters(data.sessions, { ...noFilters, courses: ['Gym'] }, null))).toHaveLength(1)
  })

  it('is one row for the teacher and room views, a row per class for the class view', () => {
    expect(rowsForView(data.sessions, 'teacher')).toEqual([gymGrade1, mathGrade2])
    expect(rowsForView(data.sessions, 'room')).toEqual([gymGrade1, mathGrade2])
    expect(rowsForView(data.sessions, 'class')).toEqual(data.sessions)
  })
})

describe('lessons published before combined lessons', () => {
  // Two lessons for one teacher at the same time: a real double booking, which stays visible.
  const artGrade1 = row({ sessionId: 'art', courseName: 'Art' })
  const musicGrade2 = row({ sessionId: 'music', courseName: 'Music', classGroupId: 'g2', classGroupName: 'Grade 2' })
  const legacy = schedule([artGrade1, musicGrade2, mathGrade2])

  it('draw exactly as before', () => {
    const cols = dayColumns(legacy, legacy.sessions, 1, 'teacher', 'u-test', true)
    expect(column(cols, 'Test Teacher')?.sessions).toEqual([
      { id: 'art', startMin: 540, endMin: 585, course: 'Art', lines: ['Grade 1'], room: 'Gym Hall', mine: true },
      { id: 'music', startMin: 540, endMin: 585, course: 'Music', lines: ['Grade 2'], room: 'Gym Hall', mine: true },
    ])
    expect(column(cols, 'Sample Teacher')?.sessions.map((s) => s.lines)).toEqual([['Grade 2']])
    expect(rowsForView(legacy.sessions, 'teacher')).toEqual(legacy.sessions)
    expect(uniqueLessons(legacy.sessions)).toHaveLength(3)
  })
})

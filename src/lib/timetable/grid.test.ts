import { describe, expect, it } from 'vitest'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import type { TimetableSession } from './types'
import { lessonColour, scheduleGrid, viewChoices, type GridCell } from './grid'

const kinds = (cells: GridCell[]) => cells.map((c) => c.kind)
const lessonKeys = (cell: GridCell) => (cell.kind === 'lessons' ? cell.lessons.map((l) => l.key) : [])

describe('scheduleGrid', () => {
  it('lays a class week out as rows of start times and breaks, one column per day', () => {
    const grid = scheduleGrid(mapleSetup(), mapleSessions(), 'class', 'g4')
    expect(grid.days).toEqual([{ iso: 1, label: 'Monday' }, { iso: 2, label: 'Tuesday' }])
    expect(grid.rows.map((r) => [r.kind, r.label, r.time])).toEqual([
      ['lesson', '8:30', ''],
      ['lesson', '9:10', ''],
      ['break', 'Recess', '9:50'],
      ['lesson', '10:05', ''],
    ])
    expect(grid.lessonCount).toBe(3)
  })

  it('puts each lesson in its day and time, with free time around it', () => {
    const [p1, p2, recess, p3] = scheduleGrid(mapleSetup(), mapleSessions(), 'class', 'g4').rows
    expect(kinds(p1.cells)).toEqual(['lessons', 'free'])
    expect(lessonKeys(p1.cells[0])).toEqual(['math:0'])
    expect(kinds(p2.cells)).toEqual(['free', 'lessons'])
    expect(recess.cells).toEqual([{ kind: 'break', label: 'Recess' }, { kind: 'break', label: 'Recess' }])
    expect(lessonKeys(p3.cells[0])).toEqual(['pe:0'])
  })

  it('names the teacher in the class view, and the other class of a combined lesson', () => {
    const rows = scheduleGrid(mapleSetup(), mapleSessions(), 'class', 'g4').rows
    const math = rows[0].cells[0]
    const pe = rows[3].cells[0]
    expect(math.kind === 'lessons' && math.lessons[0]).toMatchObject({ title: 'Math', sub: 'Test Teacher', startMin: 510, endMin: 550, day: 1 })
    expect(pe.kind === 'lessons' && pe.lessons[0].sub).toBe('Other Teacher · with Grade 5')
  })

  it('shows a combined lesson for every class in it', () => {
    const grid = scheduleGrid(mapleSetup(), mapleSessions(), 'class', 'g5')
    expect(grid.lessonCount).toBe(1)
    const pe = grid.rows[3].cells[0]
    expect(pe.kind === 'lessons' && pe.lessons[0].sub).toBe('Other Teacher · with Grade 4')
    // The rows stay the same as for every other class, so they don't jump when another class is picked.
    expect(grid.rows.map((r) => r.label)).toEqual(['8:30', '9:10', 'Recess', '10:05'])
  })

  it('names the classes in the teacher view, and classes and teacher in the room view', () => {
    const teacher = scheduleGrid(mapleSetup(), mapleSessions(), 'teacher', 't1')
    expect(teacher.lessonCount).toBe(2)
    const first = teacher.rows[0].cells[0]
    expect(first.kind === 'lessons' && first.lessons[0].sub).toBe('Grade 4')
    const room = scheduleGrid(mapleSetup(), mapleSessions(), 'room', 'gym')
    expect(room.lessonCount).toBe(1)
    const pe = room.rows[3].cells[0]
    expect(pe.kind === 'lessons' && pe.lessons[0].sub).toBe('Grade 4 and Grade 5 · Other Teacher')
  })

  it('lets a long lesson span the rows it covers', () => {
    const sessions: TimetableSession[] = [
      ...mapleSessions(),
      { courseId: 'pe', sessionIndex: 1, classGroupId: 'g4', day: 1, startMin: 645, endMin: 685, teacherId: 't2', roomId: 'gym' },
      { courseId: 'math', sessionIndex: 2, classGroupId: 'g4', day: 2, startMin: 605, endMin: 685, teacherId: 't1' },
    ]
    const rows = scheduleGrid(mapleSetup(), sessions, 'class', 'g4').rows
    expect(rows.map((r) => r.label)).toEqual(['8:30', '9:10', 'Recess', '10:05', '10:45'])
    const double = rows[3].cells[1]
    expect(double.kind === 'lessons' && double.span).toBe(2)
    expect(rows[4].cells[1]).toEqual({ kind: 'covered' })
    expect(rows[4].cells[0].kind).toBe('lessons')
  })

  it('stacks lessons that run at the same time for one class (a split class)', () => {
    const sessions: TimetableSession[] = [
      ...mapleSessions(),
      { courseId: 'art', sessionIndex: 0, classGroupId: 'g4', day: 1, startMin: 510, endMin: 550, teacherId: 't2', courseName: 'Art' },
    ]
    const cell = scheduleGrid(mapleSetup(), sessions, 'class', 'g4').rows[0].cells[0]
    expect(lessonKeys(cell)).toEqual(['math:0', 'art:0'])
    expect(cell.kind === 'lessons' && cell.lessons[1].title).toBe('Art')
  })

  it('greys out time outside a day’s hours', () => {
    const setup = mapleSetup()
    setup.days[1] = { ...setup.days[1], ranges: [{ startMin: 510, endMin: 590 }], breaks: [] }
    const rows = scheduleGrid(setup, mapleSessions(), 'class', 'g4').rows
    expect(rows[2].cells[1]).toEqual({ kind: 'off' })
    expect(rows[3].cells[1]).toEqual({ kind: 'off' })
  })

  it('leaves out breaks for other classes, and breaks after the last lesson', () => {
    const setup = mapleSetup()
    setup.days = setup.days.map((d) => ({ ...d, breaks: [...d.breaks, { id: 'g5-snack', label: 'Snack', startMin: 550, endMin: 560, groupIds: ['g5'] }] }))
    const labels = scheduleGrid(setup, mapleSessions(), 'class', 'g4').rows.map((r) => r.label)
    expect(labels).not.toContain('Snack')
    expect(labels).not.toContain('Lunch')
    expect(scheduleGrid(setup, mapleSessions(), 'class', 'g5').rows.map((r) => r.label)).toContain('Snack')
  })

  it('adds a day it finds in the lessons but not in the setup', () => {
    const sessions: TimetableSession[] = [
      ...mapleSessions(),
      { courseId: 'math', sessionIndex: 2, classGroupId: 'g4', day: 3, startMin: 510, endMin: 550, teacherId: 't1' },
    ]
    expect(scheduleGrid(mapleSetup(), sessions, 'class', 'g4').days.map((d) => d.label)).toEqual(['Monday', 'Tuesday', 'Wednesday'])
    const camp = { ...mapleSetup(), template: 'camp' as const }
    expect(scheduleGrid(camp, sessions, 'class', 'g4').days.map((d) => d.label)).toEqual(['Monday', 'Tuesday', 'Day 3'])
  })

  it('treats a day with no hours given as open while lessons are on', () => {
    const setup = mapleSetup()
    setup.days = setup.days.map((d) => ({ ...d, ranges: [], breaks: [] }))
    const rows = scheduleGrid(setup, mapleSessions(), 'class', 'g4').rows
    expect(kinds(rows[0].cells)).toEqual(['lessons', 'free'])
  })

  it('has no rows when there are no lessons', () => {
    expect(scheduleGrid(mapleSetup(), [], 'class', 'g4')).toEqual({ days: [{ iso: 1, label: 'Monday' }, { iso: 2, label: 'Tuesday' }], rows: [], lessonCount: 0 })
  })
})

describe('lessonColour', () => {
  it('gives a subject the same colour everywhere, and the first subjects different ones', () => {
    const setup = mapleSetup()
    expect(lessonColour('Math', setup)).toBe(lessonColour('Math', setup))
    expect(lessonColour('Math', setup)).not.toBe(lessonColour('PE', setup))
    expect(lessonColour('Math', setup)).toMatch(/^bg-\S+ text-\S+$/)
    expect(lessonColour('Something new', setup)).toMatch(/^bg-\S+ text-\S+$/)
  })
})

describe('viewChoices', () => {
  it('lists the classes, teachers or rooms to pick from', () => {
    const setup = mapleSetup()
    expect(viewChoices(setup, 'class')).toEqual([{ id: 'g4', name: 'Grade 4' }, { id: 'g5', name: 'Grade 5' }])
    expect(viewChoices(setup, 'teacher').map((c) => c.name)).toEqual(['Test Teacher', 'Other Teacher'])
    expect(viewChoices(setup, 'room')).toEqual([{ id: 'gym', name: 'Gym' }])
    expect(viewChoices(setup, 'day')).toEqual([{ id: 'mon', name: 'Monday' }, { id: 'tue', name: 'Tuesday' }])
  })
})

describe('scheduleGrid with lessons the setup does not name', () => {
  // A closest week (or any reply) can name a subject, teacher, class, room or day the setup on
  // screen doesn't have. The grid still draws, with plain words where a name is missing.
  const strays = (): TimetableSession[] => [
    ...mapleSessions(),
    { courseId: 'gone-subject', sessionIndex: 0, classGroupId: 'g4', day: 1, startMin: 550, endMin: 590, teacherId: 'gone-teacher', roomId: 'gone-room' },
    { courseId: 'math', sessionIndex: 9, classGroupId: 'gone-class', day: 2, startMin: 510, endMin: 550, teacherId: 't1' },
    { courseId: 'art', courseName: 'Art', sessionIndex: 0, classGroupId: 'g4', day: 5, startMin: 510, endMin: 550, teacherId: 't1' },
  ]

  it('draws every view without throwing', () => {
    const setup = mapleSetup()
    for (const [view, id] of [['class', 'g4'], ['class', 'gone-class'], ['teacher', 't1'], ['teacher', 'gone-teacher'], ['room', 'gym'], ['room', 'gone-room']] as const) {
      expect(() => scheduleGrid(setup, strays(), view, id), `${view} ${id}`).not.toThrow()
    }
  })

  it('names what it can and falls back for the rest', () => {
    const grid = scheduleGrid(mapleSetup(), strays(), 'class', 'g4')
    const lessons = grid.rows.flatMap((r) => r.cells).flatMap((c) => (c.kind === 'lessons' ? c.lessons : []))
    expect(lessons.find((l) => l.key === 'gone-subject:0')).toMatchObject({ title: 'Lesson', sub: '' })
    expect(lessons.find((l) => l.key === 'art:0')).toMatchObject({ title: 'Art', sub: 'Test Teacher' })
    // A day the setup doesn't have still gets a column.
    expect(grid.days.map((d) => d.label)).toEqual(['Monday', 'Tuesday', 'Friday'])
  })

  it("shows a stray teacher's or room's lessons only when that one is picked", () => {
    expect(scheduleGrid(mapleSetup(), strays(), 'teacher', 'gone-teacher').lessonCount).toBe(1)
    expect(scheduleGrid(mapleSetup(), strays(), 'room', 'gone-room').lessonCount).toBe(1)
    expect(scheduleGrid(mapleSetup(), strays(), 'class', 'gone-class').lessonCount).toBe(1)
  })
})

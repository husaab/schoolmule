import type { TimetableSession, TimetableSetup } from '@/lib/timetable/types'

// Made-up school for tests: "Maple Grove Academy".
const ranges = [{ startMin: 510, endMin: 900 }] // 8:30 to 15:00
const breaks = [
  { id: 'recess', label: 'Recess', startMin: 590, endMin: 605 },
  { id: 'lunch', label: 'Lunch', startMin: 685, endMin: 725 },
  { id: 'pm-recess', label: 'Afternoon recess', startMin: 805, endMin: 820 },
]

export const mapleSetup = (): TimetableSetup => ({
  version: 1,
  template: 'school',
  defaultMinutes: 40,
  days: [
    { id: 'mon', label: 'Monday', iso: 1, ranges, breaks },
    { id: 'tue', label: 'Tuesday', iso: 2, ranges, breaks },
  ],
  groups: [
    { id: 'g4', name: 'Grade 4' },
    { id: 'g5', name: 'Grade 5' },
  ],
  people: [
    { id: 't1', name: 'Test Teacher' },
    { id: 't2', name: 'Other Teacher' },
  ],
  places: [{ id: 'gym', name: 'Gym' }],
  activities: [
    { id: 'math', name: 'Math', groupIds: ['g4'], peopleIds: ['t1'], perWeek: 2 },
    { id: 'pe', name: 'PE', groupIds: ['g4', 'g5'], peopleIds: ['t2'], placeId: 'gym', perWeek: 1 },
  ],
  rules: [],
})

export const mapleSessions = (): TimetableSession[] => [
  { courseId: 'math', sessionIndex: 0, classGroupId: 'g4', day: 1, startMin: 510, endMin: 550, teacherId: 't1' },
  { courseId: 'math', sessionIndex: 1, classGroupId: 'g4', day: 2, startMin: 550, endMin: 590, teacherId: 't1' },
  { courseId: 'pe', sessionIndex: 0, classGroupId: 'g4', day: 1, startMin: 605, endMin: 645, teacherId: 't2', roomId: 'gym' },
]

import { beforeEach, describe, expect, it } from 'vitest'
import { useTimetableGeneratorStore } from './useTimetableGeneratorStore'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import type { ReadResult } from '@/lib/timetable/types'

const store = () => useTimetableGeneratorStore.getState()

const readResult = (): ReadResult => ({
  setup: mapleSetup(),
  questions: [{ id: 'q1', text: 'Which?', options: [{ label: 'A', patch: [{ op: 'replace', path: '/defaultMinutes', value: 50 }] }] }],
  assumptions: [], unhandled: [], quickCheck: { fits: true, items: [] }, summary: 's',
})

beforeEach(() => store().reset())

describe('useTimetableGeneratorStore', () => {
  it('loads a read result and applies an answer to the setup', () => {
    store().loadReadResult(readResult())
    expect(store().setup?.defaultMinutes).toBe(40)
    store().answer('q1', 0)
    expect(store().answers).toEqual({ q1: 0 })
    expect(store().setup?.defaultMinutes).toBe(50)
  })

  it('swaps sessions, and undo puts them back', () => {
    store().loadSessions(mapleSessions())
    store().swap('math:0', 'pe:0')
    expect(store().sessions.find((s) => s.courseId === 'math')?.startMin).toBe(605)
    expect(store().undoStack).toHaveLength(1)
    store().undo()
    expect(store().sessions).toEqual(mapleSessions())
    expect(store().undoStack).toHaveLength(0)
  })

  it('shares one undo stack between swaps and setup patches', () => {
    store().loadReadResult(readResult())
    store().loadSessions(mapleSessions())
    store().applyPatch([{ op: 'replace', path: '/defaultMinutes', value: 30 }])
    store().swap('math:0', 'pe:0')
    store().undo()
    expect(store().sessions).toEqual(mapleSessions())
    expect(store().setup?.defaultMinutes).toBe(30)
    store().undo()
    expect(store().setup?.defaultMinutes).toBe(40)
    store().undo() // nothing left: harmless
    expect(store().setup?.defaultMinutes).toBe(40)
  })

  it('picks a run option, and sets view and pick', () => {
    store().addRun({ id: 'r1', options: [
      { index: 0, scheduleId: 's0', title: 'Option 1', sessions: [] },
      { index: 1, scheduleId: 's1', title: 'Option 2', sessions: mapleSessions() },
    ] })
    store().selectOption(1)
    expect(store().selectedOption).toBe(1)
    expect(store().sessions).toHaveLength(3)
    store().setView('teacher', 't1')
    expect(store().view).toBe('teacher')
    expect(store().pick).toBe('t1')
  })

  it('leaves everything as it was when an answer\'s patch does not fit', () => {
    const result = readResult()
    result.questions[0].options[0].patch = [{ op: 'replace', path: '/nope/missing', value: 1 }]
    store().loadReadResult(result)
    expect(store().answer('q1', 0)).toBe(false)
    expect(store().answers).toEqual({})
    expect(store().setup).toEqual(mapleSetup())
    expect(store().undoStack).toHaveLength(0)
    expect(store().error).toMatch(/doesn't fit/)
  })

  it('applies two duplicate-merge answers in either order, each moved onto the setup the other left', () => {
    // The read found each teacher twice; each question merges one pair. Each patch was written against
    // the read's setup, so the second answered points past the teacher the first one removed.
    const people = [
      { id: 't1', name: 'Test Teacher' },
      { id: 't1b', name: 'T. Teacher' },
      { id: 't2', name: 'Other Teacher' },
      { id: 't2b', name: 'O. Teacher' },
    ]
    const setup = { ...mapleSetup(), people, activities: mapleSetup().activities.map((a, i) => ({ ...a, peopleIds: [i === 0 ? 't1b' : 't2b'] })) }
    const merges: ReadResult = {
      ...readResult(),
      setup,
      questions: [
        { id: 'same1', text: 'Is T. Teacher the same as Test Teacher?', options: [{ label: 'Same', patch: [
          { op: 'replace', path: '/activities/0/peopleIds', value: ['t1'] },
          { op: 'remove', path: '/people/1' },
        ] }] },
        { id: 'same2', text: 'Is O. Teacher the same as Other Teacher?', options: [{ label: 'Same', patch: [
          { op: 'replace', path: '/activities/1/peopleIds', value: ['t2'] },
          { op: 'remove', path: '/people/3' },
        ] }] },
      ],
    }
    for (const order of [['same1', 'same2'], ['same2', 'same1']]) {
      store().reset()
      store().loadReadResult(merges)
      for (const id of order) expect(store().answer(id, 0)).toBe(true)
      expect(store().setup?.people.map((p) => p.id)).toEqual(['t1', 't2'])
      expect(store().setup?.activities.map((a) => a.peopleIds)).toEqual([['t1'], ['t2']])
      expect(store().answers).toEqual({ same1: 0, same2: 0 })
    }
  })

  it('refuses an answer whose teacher was deleted by hand, and says so', () => {
    const result = readResult()
    result.questions[0].options[0].patch = [{ op: 'replace', path: '/people/1/name', value: 'Renamed' }]
    store().loadReadResult(result)
    store().setSetup({ ...mapleSetup(), people: [mapleSetup().people[0]] })
    expect(store().answer('q1', 0)).toBe(false)
    expect(store().answers).toEqual({})
    expect(store().error).toMatch(/doesn't fit/)
  })

  it('does not push an undo step for a swap with an unknown key', () => {
    store().loadSessions(mapleSessions())
    store().swap('math:0', 'nope:9')
    expect(store().undoStack).toHaveLength(0)
    expect(store().sessions).toEqual(mapleSessions())
  })
})

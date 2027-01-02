import { beforeEach, describe, expect, it } from 'vitest'
import { useSchedulePlannerStore } from './useSchedulePlannerStore'
import type { GenerateMeta, ScheduleCandidate, ScheduleSession } from '@/services/types/schedulePlanner'

const session = (courseId: string, day: number, startMin: number): ScheduleSession => ({
  courseId, sessionIndex: 0, classGroupId: 'g4', courseName: courseId, day, startMin, endMin: startMin + 40, teacherId: 't1', roomId: null, pinned: false,
})
const meta: GenerateMeta = { requested: 2, returned: 2, elapsedMs: 100, timedOut: false, seed: 1, warnings: [] }
const candidates = (): ScheduleCandidate[] => [
  { candidateIndex: 0, title: 'Fewest gaps', sessions: [session('math', 1, 510), session('art', 1, 550)] },
  { candidateIndex: 1, title: 'Even days', sessions: [session('math', 2, 510), session('art', 2, 550)] },
]

beforeEach(() => useSchedulePlannerStore.getState().reset())

describe('replaceSessions (a checked swap)', () => {
  it('changes the sessions on screen and keeps the options to page through', () => {
    const st = useSchedulePlannerStore.getState()
    st.setCandidates(candidates(), meta)
    st.selectCandidate(1)
    const swapped = [session('math', 2, 550), session('art', 2, 510)]
    useSchedulePlannerStore.getState().replaceSessions(swapped)
    const after = useSchedulePlannerStore.getState()
    expect(after.workingSessions).toBe(swapped)
    expect(after.candidates).toHaveLength(2)
    expect(after.candidates[1].title).toBe('Even days')
    expect(after.dirty).toBe(true)
  })

  it('keeps the swap when the person pages away and back', () => {
    const st = useSchedulePlannerStore.getState()
    st.setCandidates(candidates(), meta)
    const swapped = [session('math', 1, 550), session('art', 1, 510)]
    useSchedulePlannerStore.getState().replaceSessions(swapped)
    useSchedulePlannerStore.getState().selectCandidate(1)
    useSchedulePlannerStore.getState().selectCandidate(0)
    expect(useSchedulePlannerStore.getState().workingSessions).toEqual(swapped)
  })

  it('works on a saved draft with no options too', () => {
    useSchedulePlannerStore.getState().loadSessions([session('math', 1, 510)])
    useSchedulePlannerStore.getState().replaceSessions([session('math', 3, 510)])
    const st = useSchedulePlannerStore.getState()
    expect(st.workingSessions[0].day).toBe(3)
    expect(st.candidates).toEqual([])
  })
})

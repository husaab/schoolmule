import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const tt = vi.hoisted(() => ({ share: vi.fn(), unshare: vi.fn(), saveSetup: vi.fn(), build: vi.fn(), getWorkspace: vi.fn() }))
vi.mock('@/services/timetableService', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/services/timetableService')>()
  return { ...real, ...tt }
})

import { failureAfterBuild, runToKeep, stepAfterBuild, type BuildOutcome } from '@/lib/timetable/flow'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import ClosestTimetable, { closestSlot } from './ClosestTimetable'
import { TEMPLATE_COPY } from './copy'
import { flowServiceFor } from './flowService'
import NothingFits from './NothingFits'

beforeEach(() => {
  for (const fn of Object.values(tt)) fn.mockReset()
  useTimetableGeneratorStore.getState().reset()
})

describe('flowService: share links', () => {
  it('turns a link off on the free page, with the backend words when it cannot', async () => {
    const svc = flowServiceFor('public')
    tt.unshare.mockResolvedValue({ ok: true })
    expect(await svc.unshare!('s1')).toEqual({ ok: true, value: { ok: true } })
    expect(tt.unshare).toHaveBeenCalledWith('s1')

    tt.unshare.mockResolvedValue({ rateLimited: true, message: 'Too many tries. Wait a minute.' })
    expect(await svc.unshare!('s1')).toEqual({ ok: false, rateLimited: true, message: 'Too many tries. Wait a minute.' })
    tt.unshare.mockResolvedValue({ workspaceExpired: true, message: 'Sign in again.' })
    expect(await svc.unshare!('s1')).toEqual({ ok: false, expired: true, message: 'Sign in again.' })
  })

  it('has no share links inside SchoolMule', () => {
    const svc = flowServiceFor('app')
    expect(svc.share).toBeUndefined()
    expect(svc.unshare).toBeUndefined()
  })
})

describe('the closest week, from the backend to Nothing fits', () => {
  const closestReply = {
    sessions: [{ ...mapleSessions()[0], scheduleId: 'sneaky-schedule' }, ...mapleSessions().slice(1)],
    unplaced: [{ activityId: 'math', groupId: 'g5', count: 2, text: '2 Math lessons for Grade 5' }],
    placedCount: 3,
    unplacedCount: 2,
    best: false,
    // Nothing on it may make it a saved timetable or a run.
    scheduleId: 'sneaky-schedule',
    runId: 'sneaky-run',
    index: 0,
    options: [{ index: 0, scheduleId: 'sneaky-schedule', sessions: mapleSessions() }],
  }
  const option = { index: 0, scheduleId: 's1', title: 'Option 1', sessions: mapleSessions().slice(0, 1) }

  /** What GeneratorFlow's finish does with a build's answer: keep a run that worked, remember a Nothing fits. */
  const take = (out: BuildOutcome, previous: ReturnType<typeof failureAfterBuild>) => {
    const run = runToKeep(out)
    if (run) useTimetableGeneratorStore.getState().addRun(run)
    return failureAfterBuild(previous, out, { mode: 'public', undoable: false, base: mapleSetup() })
  }

  it('never reaches the store as a run, an option or a scheduleId', async () => {
    const svc = flowServiceFor('public')
    useTimetableGeneratorStore.getState().setSetup(mapleSetup())
    tt.saveSetup.mockResolvedValue({ ok: true })

    // A timetable that worked first, then a change where nothing fits.
    tt.build.mockResolvedValueOnce({ ok: true, run: { id: 'run1', options: [option] }, runsLeft: 2 })
    const worked = take(await svc.build(mapleSetup(), {}), null)
    expect(worked).toBeNull()
    const before = useTimetableGeneratorStore.getState()

    tt.build.mockResolvedValueOnce({
      ok: false, reason: 'infeasible', runsLeft: 2, closest: closestReply,
      explanation: { causes: [{ text: 'Math needs more periods than Test Teacher has.' }], fixes: [] },
    })
    const out = await svc.build(mapleSetup(), {})
    expect(stepAfterBuild(out, 'public')).toBe('nothingFits')
    const failure = take(out, worked)
    expect(failure?.closest?.unplacedCount).toBe(2)

    // Nothing fits draws it, and the week opens.
    const page = renderToStaticMarkup(createElement(NothingFits, {
      setup: mapleSetup(), copy: TEMPLATE_COPY.school, mode: 'public', explanation: failure?.explanation,
      onUseFix: () => {}, onSayDifferently: () => {}, closest: closestSlot(failure, 'public', mapleSetup(), TEMPLATE_COPY.school),
    }))
    expect(page).toContain('See the best timetable we found: everything placed except 2 lessons.')
    renderToStaticMarkup(createElement(ClosestTimetable, { closest: failure!.closest!, setup: mapleSetup(), copy: TEMPLATE_COPY.school, defaultOpen: true }))

    const after = useTimetableGeneratorStore.getState()
    expect(after.runs).toBe(before.runs)
    expect(after.runs).toEqual([{ id: 'run1', options: [option] }])
    expect(after.sessions).toBe(before.sessions)
    expect(after.selectedOption).toBe(0)
    expect(JSON.stringify(after)).not.toContain('sneaky')
    // The failure keeps only the contract's fields.
    expect(Object.keys(failure!.closest!).sort()).toEqual(['best', 'placedCount', 'sessions', 'unplaced', 'unplacedCount'])
    expect(JSON.stringify({ ...failure!.closest!, sessions: [] })).not.toContain('sneaky')
  })
})

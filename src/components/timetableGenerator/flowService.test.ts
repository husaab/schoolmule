import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const tt = vi.hoisted(() => ({
  share: vi.fn(), unshare: vi.fn(), saveSetup: vi.fn(), build: vi.fn(), getWorkspace: vi.fn(), applySetup: vi.fn(), appSetup: vi.fn(),
}))
vi.mock('@/services/timetableService', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/services/timetableService')>()
  return { ...real, ...tt }
})
const generateSchedules = vi.hoisted(() => vi.fn())
vi.mock('@/services/schedulePlannerService', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/services/schedulePlannerService')>()
  return { ...real, generateSchedules }
})

import { ApiError } from '@/services/apiClient'
import { failureAfterBuild, runToKeep, saysNotCounted, stepAfterBuild, type BuildOutcome } from '@/lib/timetable/flow'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import ClosestTimetable, { closestSlot } from './ClosestTimetable'
import { ERRORS, TEMPLATE_COPY } from './copy'
import { flowServiceFor } from './flowService'
import NothingFits from './NothingFits'

beforeEach(() => {
  for (const fn of Object.values(tt)) fn.mockReset()
  generateSchedules.mockReset()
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

describe('flowService: a build that threw on the free page', () => {
  it('reads the workspace again for what is left, and never says the try did not count', async () => {
    const svc = flowServiceFor('public')
    tt.saveSetup.mockResolvedValue({ ok: true })
    // A 504 from the proxy: the backend may have finished, and counted, the build.
    tt.build.mockRejectedValue(new ApiError('Gateway Timeout', { status: 504 }))
    tt.getWorkspace.mockResolvedValue({ workspace: { runsLeft: 1 } })
    const out = await svc.build(mapleSetup(), {})
    expect(tt.getWorkspace).toHaveBeenCalledTimes(1)
    expect(out).toEqual({ ok: false, reason: 'error', message: ERRORS.generic, runsLeft: 1 })
    expect(saysNotCounted(out, 'public')).toBe(false)
  })

  it('a dropped connection the same way, with nothing left to say when the workspace cannot be read either', async () => {
    const svc = flowServiceFor('public')
    tt.saveSetup.mockResolvedValue({ ok: true })
    tt.build.mockRejectedValue(new TypeError('Failed to fetch'))
    tt.getWorkspace.mockRejectedValue(new TypeError('Failed to fetch'))
    const out = await svc.build(mapleSetup(), {})
    expect(out).toEqual({ ok: false, reason: 'error', message: ERRORS.generic })
    expect(saysNotCounted(out, 'public')).toBe(false)
  })

  it("says the try didn't count when the backend answered busy", async () => {
    const svc = flowServiceFor('public')
    tt.saveSetup.mockResolvedValue({ ok: true })
    tt.build.mockResolvedValue({ ok: false, reason: 'busy', message: 'The timetable builder is busy. Try again in a minute.', runsLeft: 2 })
    const out = await svc.build(mapleSetup(), {})
    expect(saysNotCounted(out, 'public')).toBe(true)
    expect(tt.getWorkspace).not.toHaveBeenCalled()
  })
})

describe('flowService inside SchoolMule', () => {
  it("is the planner's own service: options keep their names, and Undo my change saves to the planner", async () => {
    tt.applySetup.mockResolvedValue({ created: 0, updated: 0, removed: 0, keptByAccount: [] })
    tt.appSetup.mockResolvedValue({ status: 'success', data: { setup: mapleSetup() } })
    generateSchedules.mockResolvedValue({
      ok: true,
      result: {
        meta: { requested: 3, returned: 1, elapsedMs: 900, timedOut: false, seed: 1, warnings: [] },
        candidates: [{ candidateIndex: 0, title: 'Fewest gaps', sessions: mapleSessions() }],
      },
    })
    const svc = flowServiceFor('app')
    const out = await svc.build(mapleSetup(), {})
    expect(out.ok && out.run.options[0].title).toBe('Fewest gaps')

    expect(svc.saveSetup).toBeDefined()
    expect(await svc.saveSetup!(mapleSetup())).toMatchObject({ ok: true })
    expect(tt.applySetup).toHaveBeenLastCalledWith(mapleSetup())
  })
})

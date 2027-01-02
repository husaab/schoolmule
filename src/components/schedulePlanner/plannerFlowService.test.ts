import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { createPlannerFlowService, type PlannerFlowDeps } from './plannerFlowService'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import type { GenerateOutcome } from '@/services/schedulePlannerService'
import { READ_ONLY_MESSAGE } from '@/lib/readOnly'

const meta = { requested: 3, returned: 2, elapsedMs: 1200, timedOut: false, seed: 1, warnings: [] }
const planner = () => ({ ...mapleSetup(), people: [{ id: 'pt-1', name: 'Test Teacher' }, { id: 'pt-2', name: 'Other Teacher' }] })

const deps = (generate: GenerateOutcome, over: Partial<PlannerFlowDeps> = {}) => {
  const order: string[] = []
  const d: PlannerFlowDeps = {
    applySetup: vi.fn(async () => {
      order.push('apply')
      return { status: 'success', data: { created: 3, updated: 0, removed: 0 } }
    }),
    readSetup: vi.fn(async () => {
      order.push('read')
      return { status: 'success', data: { setup: planner() } }
    }),
    generate: vi.fn(async () => {
      order.push('generate')
      return generate
    }),
    checkSwap: vi.fn(async () => ({ status: 'success', data: { tone: 'warn', message: 'Math lands after lunch.' } })),
    ...over,
  }
  return { d, order }
}

const ok: GenerateOutcome = {
  ok: true,
  result: {
    meta,
    candidates: [
      { candidateIndex: 0, title: 'Fewest gaps', sessions: mapleSessions() as never, metrics: { teacherLoadStdDev: 0, avgGapMinutesPerClass: 0, preferences: { kept: 2, total: 3, missed: [] } } },
      { candidateIndex: 1, sessions: mapleSessions() as never },
    ],
  },
}

describe("the planner's build", () => {
  it('updates the planner, reads it back, then runs the planner\'s own generate', async () => {
    const onGenerated = vi.fn()
    const { d, order } = deps(ok, { onGenerated })
    const out = await createPlannerFlowService(d).build(mapleSetup(), { pins: [{ courseId: 'math', sessionIndex: 0, day: 1, startMin: 510, teacherId: 't1', roomId: null }] })
    expect(order).toEqual(['apply', 'read', 'generate'])
    expect(d.applySetup).toHaveBeenCalledWith(mapleSetup())
    expect(d.generate).toHaveBeenCalledWith({ numCandidates: 3, pinnedSessions: [{ courseId: 'math', sessionIndex: 0, day: 1, startMin: 510, teacherId: 't1', roomId: null }] })
    expect(onGenerated).toHaveBeenCalledWith(ok.ok ? ok.result : null)
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.run.options.map((o) => [o.index, o.title])).toEqual([[0, 'Fewest gaps'], [1, '']])
    expect(out.run.options[0].metrics).toMatchObject({ preferences: { kept: 2, total: 3 } })
    // The planner's ids name the lessons, so its own setup comes back with them.
    expect(out.setup?.people[0].id).toBe('pt-1')
  })

  it('sends no pins when nothing was moved', async () => {
    const { d } = deps(ok)
    await createPlannerFlowService(d).build(mapleSetup(), {})
    expect(d.generate).toHaveBeenCalledWith({ numCandidates: 3 })
  })

  it('shows why nothing fits, against the setup the backend explained', async () => {
    const explanation = { causes: [{ text: 'Grade 4 needs 32 lessons but has 30 periods.', numbers: { needed: 32, available: 30 } }], fixes: [] }
    const { d } = deps({ ok: false, kind: 'infeasible', status: 422, message: 'No valid schedule', failure: null, explanation })
    const out = await createPlannerFlowService(d).build(mapleSetup(), {})
    expect(out).toMatchObject({ ok: false, reason: 'infeasible', explanation: { causes: [{ text: 'Grade 4 needs 32 lessons but has 30 periods.' }] } })
    expect(!out.ok && out.setup?.people[0].id).toBe('pt-1')
  })

  it('says busy in the backend\'s words, so Try again shows', async () => {
    const { d } = deps({ ok: false, kind: 'busy', status: 503, message: 'The scheduler is busy right now.', failure: null })
    expect(await createPlannerFlowService(d).build(mapleSetup(), {})).toMatchObject({ ok: false, reason: 'busy', message: 'The scheduler is busy right now.' })
  })

  it('keeps the plain words of every other refusal', async () => {
    for (const kind of ['needsCpsat', 'internal', 'rateLimited', 'error'] as const) {
      const { d } = deps({ ok: false, kind, status: 422, message: `words for ${kind}`, failure: null })
      expect(await createPlannerFlowService(d).build(mapleSetup(), {})).toMatchObject({ ok: false, reason: 'error', message: `words for ${kind}` })
    }
  })

  it('an older infeasible answer without an explanation still says something plain', async () => {
    const { d } = deps({ ok: false, kind: 'infeasible', status: 422, message: 'Teacher overbooked', failure: null })
    expect(await createPlannerFlowService(d).build(mapleSetup(), {})).toMatchObject({ ok: false, reason: 'infeasible', message: 'Teacher overbooked' })
  })

  it('hands over the accounts the planner kept, once, before generating', async () => {
    const kept = [{ id: 'pt-1', name: 'Sr. Amina', was: 'Amina Test' }]
    const onKeptAccounts = vi.fn()
    const { d } = deps(ok, {
      onKeptAccounts,
      applySetup: vi.fn(async () => ({ status: 'success', data: { created: 0, updated: 1, removed: 0, keptByAccount: kept } })),
    })
    await createPlannerFlowService(d).build(mapleSetup(), {})
    expect(onKeptAccounts).toHaveBeenCalledTimes(1)
    expect(onKeptAccounts).toHaveBeenCalledWith(kept)
  })

  it('does not call it when no account was kept or the field is missing', async () => {
    const onKeptAccounts = vi.fn()
    const { d } = deps(ok, { onKeptAccounts })
    await createPlannerFlowService(d).build(mapleSetup(), {})
    expect(onKeptAccounts).not.toHaveBeenCalled()
  })

  it('stops before generating when the planner refuses the setup', async () => {
    const { d } = deps(ok, {
      applySetup: vi.fn(async () => {
        throw new ApiError('Grade 4 has a lesson with no teacher.', { status: 400 })
      }),
    })
    const out = await createPlannerFlowService(d).build(mapleSetup(), {})
    expect(out).toMatchObject({ ok: false, reason: 'error', message: 'Grade 4 has a lesson with no teacher.' })
    expect(d.generate).not.toHaveBeenCalled()
  })

  it("at a read-only school, says main's one sentence as a plain notice, whether the save or the generate refused", async () => {
    const readOnly = new ApiError(READ_ONLY_MESSAGE, { status: 402, code: 'SCHOOL_READ_ONLY' })
    const refusedSave = deps(ok, { applySetup: vi.fn(async () => { throw readOnly }) })
    expect(await createPlannerFlowService(refusedSave.d).build(mapleSetup(), {}))
      .toEqual({ ok: false, reason: 'error', message: READ_ONLY_MESSAGE, paused: true })
    expect(refusedSave.d.generate).not.toHaveBeenCalled()

    const refusedGenerate = deps({ ok: false, kind: 'readOnly', status: 402, message: READ_ONLY_MESSAGE, failure: null })
    expect(await createPlannerFlowService(refusedGenerate.d).build(mapleSetup(), {}))
      .toMatchObject({ ok: false, reason: 'error', message: READ_ONLY_MESSAGE, paused: true })
  })

  it("a swap or Undo my change at a read-only school says main's one sentence", async () => {
    const readOnly = new ApiError(READ_ONLY_MESSAGE, { status: 402, code: 'SCHOOL_READ_ONLY' })
    const { d } = deps(ok, {
      applySetup: vi.fn(async () => { throw readOnly }),
      checkSwap: vi.fn(async () => { throw readOnly }),
    })
    const svc = createPlannerFlowService(d)
    expect(await svc.checkSwap({ runId: '', optionIndex: 0, sessions: mapleSessions(), a: 'math:0', b: 'pe:0' }))
      .toEqual({ ok: false, paused: true, message: READ_ONLY_MESSAGE })
    expect(await svc.saveSetup!(mapleSetup())).toEqual({ ok: false, paused: true, message: READ_ONLY_MESSAGE })
  })

  it('checks a swap with the planner and reads its answer', async () => {
    const { d } = deps(ok)
    const out = await createPlannerFlowService(d).checkSwap({ runId: '', optionIndex: 0, sessions: mapleSessions(), a: 'math:0', b: 'pe:0' })
    expect(d.checkSwap).toHaveBeenCalledWith({ sessions: mapleSessions(), a: 'math:0', b: 'pe:0' })
    expect(out).toEqual({ ok: true, value: { tone: 'warn', message: 'Math lands after lunch.' } })
  })
})

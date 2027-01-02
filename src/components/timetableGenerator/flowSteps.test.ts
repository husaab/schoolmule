import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { GenerateOutcome } from '@/services/schedulePlannerService'
import { createPlannerFlowService, type PlannerFlowDeps } from '@/components/schedulePlanner/plannerFlowService'
import type { TimetableSetup } from '@/lib/timetable/types'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { mapleSetup } from '@/test/timetableFixtures'
import { adoptSetup, backFromSignIn, reviseHere, undoSetupChange } from './flowSteps'
import type { GeneratorService } from './service'

const store = () => useTimetableGeneratorStore.getState()

// The planner's own setup, with its own ids (GET /schedule-planner/setup).
const plannerSetup = (): TimetableSetup => ({
  ...mapleSetup(),
  people: [
    { id: '2b1f8c4e-1a2b-4c3d-8e9f-000000000001', name: 'Test Teacher' },
    { id: '2b1f8c4e-1a2b-4c3d-8e9f-000000000002', name: 'Other Teacher' },
  ],
})

const addArtTeacher = { op: 'add' as const, path: '/people/-', value: { id: 'art-teacher', name: 'Art Teacher' } }

const reviser = (): GeneratorService => ({
  read: vi.fn(),
  revise: vi.fn(async () => ({ ok: true as const, value: { patch: [addArtTeacher], summary: 'Added Art Teacher.' } })),
})

const nothingFits: GenerateOutcome = {
  ok: false,
  kind: 'infeasible',
  status: 422,
  message: 'No valid schedule',
  failure: null,
  explanation: { causes: [{ text: 'Art Teacher has no free period on Tuesday.' }], fixes: [] },
}

/** The planner, with `readBack` as what GET /setup answers after apply-setup. */
const planner = (readBack: () => TimetableSetup | null, over: Partial<PlannerFlowDeps> = {}) => {
  const deps: PlannerFlowDeps = {
    applySetup: vi.fn(async () => ({ status: 'success', data: { created: 1, updated: 0, removed: 0 } })),
    readSetup: vi.fn(async () => ({ status: 'success', data: { setup: readBack() } })),
    generate: vi.fn(async () => nothingFits),
    checkSwap: vi.fn(),
    ...over,
  }
  return { deps, svc: createPlannerFlowService(deps) }
}

/** What the planner holds after a save: the same setup, with ids of its own for anything new. */
const withPlannerIds = (setup: TimetableSetup): TimetableSetup => ({
  ...setup,
  people: setup.people.map((p) => (p.id === 'art-teacher' ? { ...p, id: '2b1f8c4e-1a2b-4c3d-8e9f-0000000000a7' } : p)),
})

beforeEach(() => {
  store().reset()
})

describe('Undo my change inside SchoolMule', () => {
  it('after a change in words and a build where nothing fits, puts the setup back on screen and in the planner', async () => {
    const before = plannerSetup()
    store().setMode('app')
    store().setSetup(before)

    // GeneratorFlow's runBuild: the change in words is worked out here, then the planner builds.
    expect(await reviseHere(reviser(), before, 'Add an art teacher')).toEqual({ ok: true })
    const revised = store().setup!
    const { deps, svc } = planner(() => withPlannerIds(revised))
    const out = await svc.build(revised, {})
    expect(out).toMatchObject({ ok: false, reason: 'infeasible' })

    // finish: Nothing fits takes the planner's read-back, with its new ids, onto the screen.
    expect(out.ok).toBe(false)
    if (out.ok || !out.setup) return
    adoptSetup(out.setup, 'app')
    expect(store().setup?.people.map((p) => p.name)).toContain('Art Teacher')

    // Undo my change.
    const saved = await undoSetupChange(svc)
    expect(store().setup).toEqual(before)
    expect(deps.applySetup).toHaveBeenLastCalledWith(before)
    expect(saved).toMatchObject({ ok: true })
  })

  it('a plain build where nothing fits has no change to undo, even though the planner gave new ids', async () => {
    const shown = { ...plannerSetup(), people: [...plannerSetup().people, { id: 'art-teacher', name: 'Art Teacher' }] }
    store().setMode('app')
    store().setSetup(shown)
    const { svc } = planner(() => withPlannerIds(shown))
    const out = await svc.build(shown, {})
    if (out.ok || !out.setup) throw new Error('expected Nothing fits with the planner setup')

    expect(adoptSetup(out.setup, 'app')).toBe(false)
    expect(store().setup).toEqual(withPlannerIds(shown))
    expect(store().undoStack).toHaveLength(0)
  })

  it('says so in plain words when the planner could not take the undo', async () => {
    const before = plannerSetup()
    store().setMode('app')
    store().setSetup(before)
    await reviseHere(reviser(), before, 'Add an art teacher')
    const { svc } = planner(() => null, {
      applySetup: vi.fn(async () => {
        throw new ApiError('Grade 4 has a lesson with no teacher.', { status: 400 })
      }),
    })

    const saved = await undoSetupChange(svc)
    expect(store().setup).toEqual(before)
    expect(saved).toEqual({ ok: false, message: 'Grade 4 has a lesson with no teacher.' })
  })
})

describe("a change in words at a read-only school", () => {
  it("says the server's reason as a plain notice, and changes nothing", async () => {
    const before = mapleSetup()
    store().setMode('app')
    store().setSetup(before)
    const off = "AI features aren't available at your school right now."
    const gen: GeneratorService = {
      read: vi.fn(),
      revise: vi.fn(async () => ({ ok: false as const, rateLimited: true as const, paused: true as const, message: off })),
    }
    expect(await reviseHere(gen, before, 'Add an art teacher')).toEqual({ ok: false, paused: true, message: off })
    expect(store().setup).toEqual(before)
  })
})

describe('a setup the free page’s backend changed', () => {
  it('goes in as one change, so Undo my change takes it back', () => {
    const before = mapleSetup()
    store().setSetup(before)
    const changed = { ...before, people: [...before.people, { id: 'art-teacher', name: 'Art Teacher' }] }

    expect(adoptSetup(changed, 'public')).toBe(true)
    expect(store().setup).toEqual(changed)
    store().undo()
    expect(store().setup).toEqual(before)
  })
})

describe('Back on the sign-in screen', () => {
  const both = { setup: true, run: true }

  it('goes back to where the session ran out', () => {
    expect(backFromSignIn('check', both)).toBe('check')
    expect(backFromSignIn('result', both)).toBe('result')
    expect(backFromSignIn('nothingFits', both)).toBe('nothingFits')
    expect(backFromSignIn('after', both)).toBe('after')
    // Save asked for the email in the middle of a build: back to the cards it was pressed from.
    expect(backFromSignIn('save', both)).toBe('check')
  })

  it('never to a screen with nothing to show', () => {
    expect(backFromSignIn('result', { setup: true, run: false })).toBe('check')
    expect(backFromSignIn('check', { setup: false, run: false })).toBe('describe')
    expect(backFromSignIn('nothingFits', { setup: false, run: false })).toBe('describe')
    expect(backFromSignIn('after', { setup: false, run: false })).toBe('describe')
  })

  it('goes to Describe from the sign-in link, "Your timetables" or a sign-in shown twice', () => {
    expect(backFromSignIn('describe', both)).toBe('describe')
    // "Your timetables" needs a session, which just ran out.
    expect(backFromSignIn('home', both)).toBe('describe')
    expect(backFromSignIn('signIn', both)).toBe('describe')
  })
})

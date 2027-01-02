// The describe page's build, inside SchoolMule: the setup on Check replaces the planner's teachers,
// rooms, classes and rules (POST /schedule-planner/apply-setup), the planner's setup is read back
// so every name matches the planner's ids, then the planner's own generate runs. Swaps are checked
// by the planner too, and Undo my change saves the setup it brings back the same way. Every call
// resolves; nothing throws into the screens.

import { applySetup, appCheckSwap, appSetup, type SwapCheck } from '@/services/timetableService'
import { generateSchedules, type GenerateOutcome } from '@/services/schedulePlannerService'
import type { GenerateRequest, GenerateResult } from '@/services/types/schedulePlanner'
import { keptAccountsFrom, type KeptAccount } from '@/lib/timetable/applyNotes'
import { isSetup, normalizeBuild, type BuildOutcome } from '@/lib/timetable/flow'
import type { TimetableSession, TimetableSetup } from '@/lib/timetable/types'
import { BUILD_MESSAGES } from '@/components/timetableGenerator/copy'
import type { FlowService } from '@/components/timetableGenerator/flowService'
import { errorMessage, isPaused, toOutcome } from '@/components/timetableGenerator/service'

export interface PlannerFlowDeps {
  applySetup: (setup: TimetableSetup) => Promise<unknown>
  readSetup: () => Promise<unknown>
  generate: (request: GenerateRequest) => Promise<GenerateOutcome>
  checkSwap: (input: { sessions: TimetableSession[]; a: string; b: string }) => Promise<unknown>
  /** The planner's own answer, so "Open in Schedule Planner" can hand its options over. */
  onGenerated?: (result: GenerateResult) => void
  /** Teachers whose staff account was kept because the new name matched it. Not called when there are none. */
  onKeptAccounts?: (kept: KeptAccount[]) => void
}

/** GET /setup answers { status, data: { setup } }, { setup } or the setup itself. */
export function setupFrom(raw: unknown): TimetableSetup | null {
  let v = raw
  if (v && typeof v === 'object' && 'data' in v) v = (v as { data: unknown }).data
  if (v && typeof v === 'object' && 'setup' in v) v = (v as { setup: unknown }).setup
  return isSetup(v) ? v : null
}

export function createPlannerFlowService(deps: PlannerFlowDeps): FlowService {
  return {
    build: async (setup, { pins }): Promise<BuildOutcome> => {
      try {
        const applied = await deps.applySetup(setup)
        const kept = keptAccountsFrom(applied)
        if (kept.length > 0) deps.onKeptAccounts?.(kept)
        const planner = setupFrom(await deps.readSetup().catch(() => null))
        const named = planner ? { setup: planner } : {}
        const out = await deps.generate({ numCandidates: 3, ...(pins?.length ? { pinnedSessions: pins } : {}) })
        if (out.ok) {
          deps.onGenerated?.(out.result)
          const options = out.result.candidates.map((c, i) => ({
            index: i,
            scheduleId: '',
            title: c.title ?? '',
            sessions: c.sessions,
            ...(c.metrics ? { metrics: c.metrics } : {}),
          }))
          return normalizeBuild({ ok: true, run: { id: '', options }, ...named }, BUILD_MESSAGES)
        }
        if (out.kind === 'infeasible') {
          return normalizeBuild(
            { ok: false, reason: 'infeasible', message: out.message, ...(out.explanation ? { explanation: out.explanation } : {}), ...named },
            BUILD_MESSAGES,
          )
        }
        // A read-only school: its one sentence, with nothing to try again.
        if (out.kind === 'readOnly') return { ok: false, reason: 'error', message: out.message, paused: true, ...named }
        // Busy keeps the backend's words and shows Try again; every other refusal says plainly why.
        return { ok: false, reason: out.kind === 'busy' ? 'busy' : 'error', message: out.message || BUILD_MESSAGES.error, ...named }
      } catch (err) {
        return { ok: false, reason: 'error', message: errorMessage(err), ...(isPaused(err) ? { paused: true as const } : {}) }
      }
    },
    checkSwap: ({ sessions, a, b }) => toOutcome<SwapCheck>(() => deps.checkSwap({ sessions, a, b })),
    // Undo my change: the planner's tables go back with the screen (a build had already saved the change).
    saveSetup: (setup) => toOutcome<unknown>(() => deps.applySetup(setup)),
  }
}

/** The real calls. */
export const plannerFlowService = (
  onGenerated?: (result: GenerateResult) => void,
  onKeptAccounts?: (kept: KeptAccount[]) => void,
): FlowService =>
  createPlannerFlowService({
    applySetup: (setup) => applySetup(setup),
    readSetup: () => appSetup(),
    generate: (request) => generateSchedules(request),
    checkSwap: (input) => appCheckSwap(input),
    onGenerated,
    onKeptAccounts,
  })

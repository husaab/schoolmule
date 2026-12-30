// The calls the steps after Check make: build, swap checks, saving hand moves, files and share links,
// and the free workspace. 'public' is the free page (workspace token); 'app' is inside SchoolMule,
// the planner's own service (schedulePlanner/plannerFlowService): a build replaces the planner's
// setup and runs the planner's own generate. Every call resolves; nothing throws into the screens.

import * as tt from '@/services/timetableService'
import type { ExportOptions, SwapCheck } from '@/services/timetableService'
import { plannerFlowService } from '@/components/schedulePlanner/plannerFlowService'
import { normalizeBuild, runsLeftOf, workspaceInfo, type BuildOutcome } from '@/lib/timetable/flow'
import type { Pin } from '@/lib/timetable/result'
import type { TimetableSession, TimetableSetup } from '@/lib/timetable/types'
import { BUILD_MESSAGES, EXPORT } from './copy'
import { errorMessage, toOutcome, type Outcome } from './service'

export interface BuildRequest {
  /** "Lock what I moved, redo the rest": these lessons stay where they are. */
  pins?: Pin[]
  /** The timetable the pins came from. */
  baseScheduleId?: string
  /** "Redo with this change": the backend works the change out, saves it, then builds. */
  instruction?: string
  /** "Use this fix": its title, for the line on the new timetable. Not sent. */
  fixTitle?: string
}

export interface SwapInput {
  runId: string
  optionIndex: number
  sessions: TimetableSession[]
  a: string
  b: string
}

export interface FlowService {
  build: (setup: TimetableSetup, request: BuildRequest) => Promise<BuildOutcome>
  checkSwap: (input: SwapInput) => Promise<Outcome<SwapCheck>>
  /** Public only: hand moves are saved to the workspace. */
  saveSchedule?: (scheduleId: string, sessions: TimetableSession[]) => Promise<Outcome<unknown>>
  exportFile?: (scheduleId: string, options: ExportOptions) => Promise<Outcome<Blob>>
  share?: (scheduleId: string) => Promise<Outcome<{ url: string }>>
  /** Public only: "Stop sharing" turns the link off; sharing again makes a new one. */
  unshare?: (scheduleId: string) => Promise<Outcome<unknown>>
  /**
   * Undo my change on Nothing fits: keeps the setup it brings back where the setup lives (the free
   * workspace; inside SchoolMule, the planner's tables).
   */
  saveSetup?: (setup: TimetableSetup) => Promise<Outcome<unknown>>
  /** Public only: whether this browser holds a workspace token. Without one, a build asks for Save first. */
  signedIn?: () => boolean
  workspace?: () => Promise<Outcome<unknown>>
  schedules?: () => Promise<Outcome<unknown>>
  schedule?: (id: string) => Promise<Outcome<unknown>>
  /** Public only: a saved timetable's new name (1 to 80 characters). */
  renameSchedule?: (id: string, title: string) => Promise<Outcome<unknown>>
  /** Public only: one saved timetable, gone for good. */
  deleteSchedule?: (id: string) => Promise<Outcome<unknown>>
  removeWorkspace?: () => Promise<Outcome<unknown>>
  moveRequest?: () => Promise<Outcome<unknown>>
  wantMore?: () => Promise<Outcome<unknown>>
}

const failed = (err: unknown): BuildOutcome => ({ ok: false, reason: 'error', message: errorMessage(err) })

/**
 * A build call that threw (a 5xx, a 504 from a proxy, a dropped connection) may still have run and
 * counted on the backend, so the workspace is read again for what is left. It never says it didn't count.
 */
const failedAfterAsking = async (err: unknown): Promise<BuildOutcome> => {
  const left = runsLeftOf(await tt.getWorkspace().catch(() => null))
  return { ...failed(err), ...(left !== undefined ? { runsLeft: left } : {}) }
}

const publicService: FlowService = {
  build: async (setup, { pins, baseScheduleId, instruction }) => {
    try {
      // "Use this fix" and hand edits on Check live only on this page until they are saved here.
      const saved = await tt.saveSetup(setup)
      if (tt.isRateLimited(saved) || tt.isWorkspaceExpired(saved)) return normalizeBuild(saved, BUILD_MESSAGES)
      const out = normalizeBuild(
        await tt.build({
          ...(pins?.length ? { pins } : {}),
          ...(baseScheduleId ? { baseScheduleId } : {}),
          ...(instruction ? { instruction } : {}),
        }),
        BUILD_MESSAGES,
      )
      // A change in words was worked out and saved by the backend: the run's names come from that setup.
      if (instruction && !out.setup && (out.ok || out.reason === 'infeasible')) {
        const next = workspaceInfo(await tt.getWorkspace().catch(() => null))?.setup
        if (next) return { ...out, setup: next }
      }
      return out
    } catch (err) {
      return failedAfterAsking(err)
    }
  },
  checkSwap: (input) => toOutcome<SwapCheck>(() => tt.checkSwap(input)),
  saveSchedule: (id, sessions) => toOutcome<unknown>(() => tt.saveSchedule(id, sessions)),
  exportFile: async (id, options) => {
    try {
      const out = await tt.exportBlob(id, options)
      if (tt.isRateLimited(out) || tt.isWorkspaceExpired(out)) return { ok: false, message: out.message }
      return { ok: true, value: out }
    } catch {
      return { ok: false, message: EXPORT.failed }
    }
  },
  share: (id) => toOutcome<{ url: string }>(() => tt.share(id)),
  unshare: (id) => toOutcome<unknown>(() => tt.unshare(id)),
  saveSetup: (setup) => toOutcome<unknown>(() => tt.saveSetup(setup)),
  signedIn: () => !!tt.getToken(),
  workspace: () => toOutcome<unknown>(() => tt.getWorkspace()),
  schedules: () => toOutcome<unknown>(() => tt.listSchedules()),
  schedule: (id) => toOutcome<unknown>(() => tt.getSchedule(id)),
  renameSchedule: (id, title) => toOutcome<unknown>(() => tt.renameSchedule(id, title)),
  deleteSchedule: (id) => toOutcome<unknown>(() => tt.deleteSchedule(id)),
  removeWorkspace: () => toOutcome<unknown>(() => tt.deleteWorkspace()),
  moveRequest: () => toOutcome<unknown>(() => tt.moveRequest()),
  wantMore: () => toOutcome<unknown>(() => tt.wantMore()),
}

/** Inside SchoolMule the default is the planner's own service (the describe page passes its own, with notes). */
export const flowServiceFor = (mode: 'public' | 'app'): FlowService => (mode === 'app' ? plannerFlowService() : publicService)

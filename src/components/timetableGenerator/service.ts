// The calls Describe and Check make, for the free page ('public') or inside SchoolMule ('app').
// Every call resolves to an Outcome: a rate limit or a refusal becomes a message to show next to
// the button, never a toast and never a throw. A read-only school's refusal and an AI limit say the
// server's words, as every other AI button and save in SchoolMule does (lib/readOnly, lib/aiFailure).

import { ApiError } from '@/services/apiClient'
import { saysSchoolIsPaused } from '@/lib/readOnly'
import * as tt from '@/services/timetableService'
import type { ReadInput } from '@/services/timetableService'
import type { QuickCheck, ReadResult, SetupPatch, TimetableSetup } from '@/lib/timetable/types'
import { ERRORS } from './copy'

export type Outcome<T> =
  | { ok: true; value: T }
  /**
   * `expired`: the free workspace's token is dead (it was cleared); sign in again to go on.
   * `paused`: the school is read-only, or its AI is off: a plain notice, and trying again won't help.
   */
  | { ok: false; message: string; rateLimited?: true; expired?: true; paused?: true }

export interface Revision {
  patch: SetupPatch
  summary: string
}

export interface GeneratorService {
  read: (input: ReadInput) => Promise<Outcome<ReadResult>>
  revise: (setup: TimetableSetup, instruction: string) => Promise<Outcome<Revision>>
  /** Only the public flow has a quick check of its own. */
  check?: (setup: TimetableSetup) => Promise<Outcome<QuickCheck>>
}

/** Statuses whose message the backend writes for people ("Paste up to 8,000 characters"). */
const PLAIN = new Set([400, 404, 409, 413, 415, 422])

/** Server words for people too: a read-only school's one sentence (lib/readOnly) and every AI limit's reason. */
const saysWhy = (err: ApiError): boolean => PLAIN.has(err.status) || saysSchoolIsPaused(err.code) || (err.code ?? '').startsWith('AI_LIMIT_')

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError && saysWhy(err) && err.message.trim()) return err.message
  return ERRORS.generic
}

/** The school is read-only (402 SCHOOL_READ_ONLY) or its AI is off (AI_LIMIT_SCHOOL_PAUSED). */
export const isPaused = (err: unknown): boolean => err instanceof ApiError && saysSchoolIsPaused(err.code)

const paused = { paused: true as const }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export async function toOutcome<T>(run: () => Promise<unknown>): Promise<Outcome<T>> {
  try {
    const out = await run()
    if (tt.isRateLimited(out)) return { ok: false, rateLimited: true, message: out.message, ...(saysSchoolIsPaused(out.code) ? paused : {}) }
    if (tt.isWorkspaceExpired(out)) return { ok: false, expired: true, message: out.message }
    // The planner's routes answer { status, data }; the public ones answer the value itself.
    if (isObject(out) && 'status' in out && 'data' in out) return { ok: true, value: out.data as T }
    return { ok: true, value: out as T }
  } catch (err) {
    return { ok: false, message: errorMessage(err), ...(isPaused(err) ? paused : {}) }
  }
}

export function serviceFor(mode: 'public' | 'app'): GeneratorService {
  if (mode === 'app') {
    return {
      read: (input) => toOutcome<ReadResult>(() => tt.appRead(input)),
      revise: (setup, instruction) => toOutcome<Revision>(() => tt.appRevise(setup, instruction)),
    }
  }
  return {
    read: (input) => toOutcome<ReadResult>(() => tt.read(input)),
    revise: (setup, instruction) => toOutcome<Revision>(() => tt.revise(setup, instruction)),
    check: (setup) => toOutcome<QuickCheck>(() => tt.check(setup)),
  }
}

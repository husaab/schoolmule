// Free timetable generator: public calls (workspace token) and the in-app twins (school login).

import apiClient, { ApiError } from './apiClient'
import { keptAccountsFrom, type KeptAccount } from '@/lib/timetable/applyNotes'
import apiUpload from './apiUpload'
import type {
  QuickCheck, ReadResult, SetupPatch, TimetableSession, TimetableSetup, TimetableViewKind,
} from '@/lib/timetable/types'

const PUBLIC = '/timetable'
const APP = '/schedule-planner'
const TOKEN_KEY = 'sm.timetable.token'

// ─── Token and errors ─────────────────────────────────────────────────────

/** The workspace token. Without a window (server rendering) there is none. */
export const getToken = (): string | null => {
  if (typeof window === 'undefined') return null
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

const setToken = (token: string | null) => {
  if (typeof window === 'undefined') return
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage can be blocked; the person just signs in again next visit.
  }
}

export const clearToken = () => setToken(null)

export interface RateLimited {
  rateLimited: true
  message: string
  /** The server's code, when it sent one: an AI limit (`AI_LIMIT_`), `AI_LIMIT_SCHOOL_PAUSED` at a read-only school. */
  code?: string
}

export const isRateLimited = (v: unknown): v is RateLimited =>
  typeof v === 'object' && v !== null && (v as RateLimited).rateLimited === true

/** A 429 becomes `{ rateLimited, message, code? }`; every other error is still thrown. */
async function guard<T>(run: () => Promise<T>): Promise<T | RateLimited> {
  try {
    return await run()
  } catch (err) {
    if (err instanceof ApiError && err.status === 429) return { rateLimited: true, message: err.message, ...(err.code ? { code: err.code } : {}) }
    throw err
  }
}

export interface WorkspaceExpired {
  workspaceExpired: true
  message: string
}

export const isWorkspaceExpired = (v: unknown): v is WorkspaceExpired =>
  typeof v === 'object' && v !== null && (v as WorkspaceExpired).workspaceExpired === true

const baseUrl = () => process.env.NEXT_PUBLIC_BASE_URL

const tokenHeader = (): Record<string, string> => {
  const token = getToken()
  return token ? { 'X-Workspace-Token': token } : {}
}

/**
 * Public calls use their own fetch, not apiClient: they must never carry the
 * SchoolMule session (Authorization) or reach its sign-out handling. A 401
 * with a workspace token means that token is dead: it is cleared and
 * `{ workspaceExpired }` comes back.
 */
async function publicFetch<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T | WorkspaceExpired> {
  const sentToken = getToken()
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  const res = await fetch(`${baseUrl()}${path}`, {
    method,
    headers: { ...(isForm || body === undefined ? {} : { 'Content-Type': 'application/json' }), ...tokenHeader() },
    ...(body === undefined ? {} : { body: isForm ? (body as FormData) : JSON.stringify(body) }),
  })
  if (!res.ok) {
    let err: { message?: string; code?: string | null; data?: unknown } = {}
    try {
      err = await res.json()
    } catch {
      err = { message: res.statusText || `Request failed (${res.status})` }
    }
    const message = err.message || 'Something went wrong'
    if (res.status === 401 && sentToken && path.startsWith(`${PUBLIC}/workspace`)) {
      clearToken()
      return { workspaceExpired: true, message }
    }
    throw new ApiError(message, { status: res.status, code: err.code ?? null, data: err.data ?? null })
  }
  return res.json() as Promise<T>
}

const get = <T>(path: string) => publicFetch<T>('GET', path)
const send = <T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) => publicFetch<T>(method, path, body)

// ─── Types ────────────────────────────────────────────────────────────────

export type Template = TimetableSetup['template']

export interface ReadInput {
  text?: string
  template: Template
  setup?: TimetableSetup
  files?: Blob[]
}

export interface Workspace {
  id?: string
  setup?: TimetableSetup | null
  runsUsed?: number
  runsLeft?: number
  [key: string]: unknown
}

export interface VerifyInput {
  email: string
  code: string
  schoolName: string
  personName: string
  role: string
  marketingConsent: boolean
  template: Template
  setup?: TimetableSetup
}

/** Signing in again with an email the workspace already has: only the email and code are sent. */
export interface SignInInput {
  email: string
  code: string
}

export interface Fix {
  id: string
  title: string
  detail: string
  patch: SetupPatch
}

export interface RunOption {
  index: number
  scheduleId: string
  title: string
  meta?: unknown
  sessions: TimetableSession[]
  metrics?: unknown
}

/**
 * Nothing fits: the week with the most lessons placed and every Must kept. To look at only: never
 * saved, never counted, never a run (flow.ts `closestFrom` reads it).
 */
export interface ClosestReply {
  sessions: TimetableSession[]
  /** `text`: "9 French lessons for Grade 7". */
  unplaced: { activityId: string; groupId: string; count: number; text: string }[]
  placedCount: number
  unplacedCount: number
  /** True when it is proved the closest possible; false when it is only the best found in time. */
  best: boolean
}

export type BuildResult =
  | { ok: true; run: { id: string; options: RunOption[] }; runsLeft: number }
  | {
      ok: false
      reason: 'infeasible'
      explanation: { causes: { text: string; numbers?: unknown }[]; fixes: Fix[] }
      closest?: ClosestReply
      message?: string
      runsLeft: number
    }
  | { ok: false; reason: 'busy' | 'timeout' | 'limit' | 'error'; message: string; runsLeft: number }

export interface BuildInput {
  pins?: unknown[]
  baseScheduleId?: string
  instruction?: string
}

export interface SwapCheck {
  tone: 'ok' | 'warn' | 'error'
  message: string
  sessions?: TimetableSession[]
}

export interface ExportOptions {
  format: 'pdf' | 'xlsx'
  view: Exclude<TimetableViewKind, 'day'>
  /** A share link's token: its exports need no workspace token. */
  shareToken?: string
}

// ─── Public: read, revise, check ──────────────────────────────────────────

const readForm = ({ text, template, setup, files }: ReadInput): FormData => {
  const form = new FormData()
  form.append('text', text ?? '')
  form.append('template', template)
  if (setup) form.append('setup', JSON.stringify(setup))
  for (const file of files ?? []) form.append('files', file)
  return form
}

export const read = (input: ReadInput) => guard(() => send<ReadResult>('POST', `${PUBLIC}/read`, readForm(input)))
export const revise = (setup: TimetableSetup, instruction: string) =>
  guard(() => send<{ setup: TimetableSetup; patch: SetupPatch; summary: string }>('POST', `${PUBLIC}/revise`, { setup, instruction }))
export const check = (setup: TimetableSetup) => guard(() => send<QuickCheck>('POST', `${PUBLIC}/check`, { setup }))
export const templates = () => guard(() => get<unknown>(`${PUBLIC}/templates`))

// ─── Public: sign-in and workspace ────────────────────────────────────────

export const requestCode = (email: string) => guard(() => send<{ sent: boolean }>('POST', `${PUBLIC}/auth/request-code`, { email }))

export const verify = (input: VerifyInput | SignInInput) =>
  guard(async () => {
    const out = await send<{ token: string; workspace: Workspace }>('POST', `${PUBLIC}/auth/verify`, input)
    if (!isWorkspaceExpired(out)) setToken(out.token)
    return out
  })

export const getWorkspace = () => guard(() => get<{ workspace: Workspace } | Workspace>(`${PUBLIC}/workspace`))
export const saveSetup = (setup: TimetableSetup) => guard(() => send<unknown>('PUT', `${PUBLIC}/workspace/setup`, { setup }))
export const moveRequest = () => guard(() => send<unknown>('POST', `${PUBLIC}/workspace/move-request`))
export const wantMore = () => guard(() => send<unknown>('POST', `${PUBLIC}/workspace/want-more`))

export const deleteWorkspace = () =>
  guard(async () => {
    const out = await send<unknown>('DELETE', `${PUBLIC}/workspace`)
    clearToken()
    return out
  })

// ─── Public: build, swaps, saved timetables ───────────────────────────────

export const build = (input: BuildInput = {}) => guard(() => send<BuildResult>('POST', `${PUBLIC}/workspace/build`, input))

export const checkSwap = (input: { runId: string; optionIndex: number; sessions: TimetableSession[]; a: string; b: string }) =>
  guard(() => send<SwapCheck>('POST', `${PUBLIC}/workspace/check-swap`, input))

export const listSchedules = () => guard(() => get<unknown[]>(`${PUBLIC}/workspace/schedules`))
export const getSchedule = (id: string) => guard(() => get<unknown>(`${PUBLIC}/workspace/schedules/${encodeURIComponent(id)}`))
/** PATCH {title} (1 to 80 characters): `{ ok, schedule }`. A timetable that is gone is a 404 with a message. */
export const renameSchedule = (id: string, title: string) =>
  guard(() => send<{ ok: true; schedule: { id: string; title: string; [key: string]: unknown } }>('PATCH', `${PUBLIC}/workspace/schedules/${encodeURIComponent(id)}`, { title }))
/** Deletes one timetable; the workspace and its other timetables stay. */
export const deleteSchedule = (id: string) => guard(() => send<{ ok: true }>('DELETE', `${PUBLIC}/workspace/schedules/${encodeURIComponent(id)}`))
export const saveSchedule = (id: string, sessions: TimetableSession[]) =>
  guard(() => send<unknown>('PUT', `${PUBLIC}/workspace/schedules/${encodeURIComponent(id)}`, { sessions }))

// ─── Public: export and share ─────────────────────────────────────────────

export const share = (scheduleId: string) =>
  guard(() => send<{ url: string }>('POST', `${PUBLIC}/workspace/schedules/${encodeURIComponent(scheduleId)}/share`))

/** "Stop sharing": the link stops working. Sharing again makes a new link. Answers `{ ok: true }`. */
export const unshare = (scheduleId: string) =>
  guard(() => send<{ ok: true }>('DELETE', `${PUBLIC}/workspace/schedules/${encodeURIComponent(scheduleId)}/share`))

export const getShared = (token: string) => guard(() => get<unknown>(`${PUBLIC}/share/${encodeURIComponent(token)}`))

/**
 * Where a file comes from. A share link's export works as a plain link; a
 * workspace export needs the X-Workspace-Token header, so fetch it with `exportBlob`.
 */
export const exportUrl = (scheduleId: string, { format, view, shareToken }: ExportOptions): string => {
  const qs = new URLSearchParams({ format, view }).toString()
  const path = shareToken
    ? `${PUBLIC}/share/${encodeURIComponent(shareToken)}/export`
    : `${PUBLIC}/workspace/schedules/${encodeURIComponent(scheduleId)}/export`
  return `${process.env.NEXT_PUBLIC_BASE_URL}${path}?${qs}`
}

/** Downloads a workspace export with the token header. A 429 gives `{ rateLimited, message }`. */
export const exportBlob = async (scheduleId: string, options: ExportOptions): Promise<Blob | RateLimited | WorkspaceExpired> => {
  const res = await fetch(exportUrl(scheduleId, options), { headers: options.shareToken ? {} : tokenHeader() })
  if (res.status === 401 && !options.shareToken) {
    clearToken()
    return { workspaceExpired: true, message: 'Your session ended. Sign in again.' }
  }
  if (res.status === 429) {
    const body = await res.json().catch(() => ({}))
    return { rateLimited: true, message: body.message || 'Too many tries. Wait a minute.' }
  }
  if (!res.ok) throw new ApiError('Could not make the file. Try again.', { status: res.status })
  return res.blob()
}

// ─── In-app twins (school login, no workspace token) ──────────────────────

// The reader and swap checks have limits of their own: a 429 is `{ rateLimited, message }`, as on the free page.
export const appRead = (input: ReadInput) => guard(() => apiUpload<ReadResult>(`${APP}/read`, readForm(input)))
export const appRevise = (setup: TimetableSetup, instruction: string) =>
  guard(() => apiClient<{ setup: TimetableSetup; patch: SetupPatch; summary: string }>(`${APP}/revise`, { method: 'POST', body: { setup, instruction } }))
export const appSetup = () => apiClient<{ setup: TimetableSetup } | TimetableSetup>(`${APP}/setup`)
/** What apply-setup did. `keptByAccount` is empty when the backend sends none (an older one). */
export interface ApplySetupResult {
  created: number
  updated: number
  removed: number
  keptByAccount: KeptAccount[]
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export const applySetup = async (setup: TimetableSetup): Promise<ApplySetupResult> => {
  const raw = await apiClient<unknown>(`${APP}/apply-setup`, { method: 'POST', body: { setup } })
  const inner = raw && typeof raw === 'object' && 'data' in raw && (raw as { data: unknown }).data && typeof (raw as { data: unknown }).data === 'object'
    ? (raw as { data: Record<string, unknown> }).data
    : ((raw ?? {}) as Record<string, unknown>)
  return { created: count(inner.created), updated: count(inner.updated), removed: count(inner.removed), keptByAccount: keptAccountsFrom(raw) }
}
export const appCheckSwap = (input: { sessions: TimetableSession[]; a: string; b: string }) =>
  guard(() => apiClient<SwapCheck>(`${APP}/check-swap`, { method: 'POST', body: input }))

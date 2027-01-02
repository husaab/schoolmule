// services/observeTimetableService.ts
// Observe → Timetable leads (platform owner only): the free timetable generator's workspaces,
// and bringing one into a school's Schedule Planner as drafts.

import apiClient from './apiClient'
import { keptAccountsFrom } from '@/lib/timetable/applyNotes'
import type {
  ObserveSchoolYear, TimetableImportInput, TimetableImportResult, TimetableLead,
} from './types/observeTimetable'

const base = '/observe/timetable-workspaces'

/** The fields this page may show. A workspace's setup never reaches it, even if the server sent one. */
const LEAD_KEYS = [
  'id', 'orgName', 'contactName', 'role', 'email', 'template', 'runsUsed', 'scheduleCount',
  'marketingConsent', 'moveRequestedAt', 'wantMoreAt', 'createdAt', 'lastActiveAt',
] as const satisfies readonly (keyof TimetableLead)[]

const pick = (row: Record<string, unknown>): TimetableLead =>
  Object.fromEntries(LEAD_KEYS.map((k) => [k, row[k] ?? (k === 'runsUsed' || k === 'scheduleCount' ? 0 : k === 'marketingConsent' ? false : null)])) as unknown as TimetableLead

/** The body may be `{ workspaces }` or the usual `{ status, data: { workspaces } }`. */
const unwrap = <T>(body: unknown): T => {
  const b = body as { data?: unknown } | null
  return (b && typeof b === 'object' && 'data' in b && b.data !== undefined ? b.data : body) as T
}

export async function listTimetableWorkspaces(): Promise<TimetableLead[]> {
  const body = unwrap<{ workspaces?: unknown }>(await apiClient<unknown>(base, { method: 'GET' }))
  const rows = Array.isArray(body?.workspaces) ? body.workspaces : []
  return rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object').map(pick)
}

/** `ok: false` on a 200 means nothing was imported; `message` then says why, in the backend's words. */
export async function importTimetableWorkspace(id: string, input: TimetableImportInput): Promise<TimetableImportResult> {
  const raw = await apiClient<unknown>(`${base}/${encodeURIComponent(id)}/import`, { method: 'POST', body: input })
  const body = unwrap<Partial<TimetableImportResult>>(raw)
  const ok = body?.ok !== false
  const said = [body?.message, (raw as { message?: unknown } | null)?.message].find((m): m is string => typeof m === 'string' && m.trim() !== '')
  return {
    ok,
    scheduleIds: Array.isArray(body?.scheduleIds) ? body.scheduleIds : [],
    keptByAccount: keptAccountsFrom(body),
    droppedLessons: typeof body?.droppedLessons === 'number' && body.droppedLessons > 0 ? Math.floor(body.droppedLessons) : 0,
    ...(!ok && said ? { message: said.trim() } : {}),
  }
}

/** A school's years, for the import form's year picker. */
export async function listSchoolYearsFor(code: string): Promise<ObserveSchoolYear[]> {
  const body = unwrap<unknown>(await apiClient<unknown>(`/observe/schools/${encodeURIComponent(code)}/school-years`, { method: 'GET' }))
  return Array.isArray(body) ? (body as ObserveSchoolYear[]) : []
}

// services/listImportService.ts
// Bringing in a school's own lists: the files go up, the server says what it
// understood, the admin corrects and checks it, and it comes in (or is undone).
// Always the caller's own school and the selected school year.

import apiClient, { ApiError, isApiError } from './apiClient'
import { apiUpload } from './apiUpload'
import type {
  ImportApplied, ImportBatch, ImportCheck, ImportInvites, ImportKind, ImportList, ImportUndone, SheetPatch,
} from './types/listImport'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/list-import'
const one = (batchId: string) => `${base}/batches/${encodeURIComponent(batchId)}`
const post = async <T>(path: string, body?: unknown): Promise<T> => (await apiClient<Envelope<T>>(path, { method: 'POST', body })).data

/** The latest imports, or `enabled: false` where the feature isn't on: the server says so, or (an older one) answers 404. */
export async function listImports(): Promise<ImportList> {
  try {
    const { enabled, batches = [] } = (await apiClient<Envelope<Partial<ImportList>>>(base, { expected: [404] })).data
    return { enabled: enabled === true, batches }
  } catch (err) {
    if (isApiError(err) && err.status === 404) return { enabled: false, batches: [] }
    throw err
  }
}

/** Reads the files. Nothing is brought in yet. `expected`: what the person said they hold. */
export async function createBatch(files: File[], expected?: ImportKind): Promise<ImportBatch> {
  const form = new FormData()
  if (expected) form.append('expected', expected)
  for (const file of files) form.append('files', file, file.name)
  return (await apiUpload<Envelope<ImportBatch>>(`${base}/batches`, form)).data
}

export const getBatch = async (batchId: string): Promise<ImportBatch> => (await apiClient<Envelope<ImportBatch>>(one(batchId))).data

/** Answers the import as it is now: another kind brings its own columns, and a grade column the values in it. */
export const updateSheet = async (batchId: string, sheetId: string, patch: SheetPatch, options: { keepalive?: boolean } = {}): Promise<ImportBatch> =>
  (await apiClient<Envelope<ImportBatch>>(`${one(batchId)}/sheets/${encodeURIComponent(sheetId)}`, { method: 'PATCH', body: patch, ...options })).data

const CHECK_WAIT_MS = 60_000

/** What would come in. Changes nothing, so one that takes too long can simply be asked again. */
export async function checkBatch(batchId: string): Promise<ImportCheck> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), CHECK_WAIT_MS)
  try {
    return (await apiClient<Envelope<ImportCheck>>(`${one(batchId)}/check`, { method: 'POST', signal: abort.signal })).data
  } catch (err) {
    if (!abort.signal.aborted) throw err
    throw new ApiError('The check took longer than a minute, so we stopped waiting. Nothing was brought in. Check again.', { status: 408, code: 'TIMEOUT' })
  } finally {
    clearTimeout(timer)
  }
}

/** `checkToken` is the last check's. 409 CHECK_AGAIN when anything it said has changed. */
export const applyBatch = (batchId: string, checkToken: string) => post<ImportApplied>(`${one(batchId)}/apply`, { checkToken })

/** Emails `most` of the people this import made who have no invitation yet. The server waits 0.6 s between two. */
export const sendBatchInvites = (batchId: string, most: number) => post<ImportInvites>(`${one(batchId)}/invites`, { most })

export const undoBatch = (batchId: string) => post<ImportUndone>(`${one(batchId)}/undo`)

/** A draft only. */
export const deleteBatch = (batchId: string) => apiClient<Envelope<unknown>>(one(batchId), { method: 'DELETE' })

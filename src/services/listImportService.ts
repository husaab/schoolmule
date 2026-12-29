// services/listImportService.ts
// Bringing in a school's own lists: the files go up, the server says what it
// understood, the admin corrects and checks it, and it comes in (or is undone).
// Always the caller's own school and the selected school year.

import apiClient, { isApiError } from './apiClient'
import { apiUpload } from './apiUpload'
import type {
  ImportApplied, ImportBatch, ImportCheck, ImportInvites, ImportList, ImportUndone, SheetPatch,
} from './types/listImport'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/list-import'
const one = (batchId: string) => `${base}/batches/${encodeURIComponent(batchId)}`
const post = async <T>(path: string, body?: unknown): Promise<T> => (await apiClient<Envelope<T>>(path, { method: 'POST', body })).data

/** The latest imports, or `enabled: false` where the server doesn't have the feature on. */
export async function listImports(): Promise<ImportList> {
  try {
    return (await apiClient<Envelope<ImportList>>(base, { expected: [404] })).data
  } catch (err) {
    if (isApiError(err) && err.status === 404) return { enabled: false, batches: [] }
    throw err
  }
}

/** Reads the files. Nothing is brought in yet. */
export async function createBatch(files: File[]): Promise<ImportBatch> {
  const form = new FormData()
  for (const file of files) form.append('files', file, file.name)
  return (await apiUpload<Envelope<ImportBatch>>(`${base}/batches`, form)).data
}

export const getBatch = async (batchId: string): Promise<ImportBatch> => (await apiClient<Envelope<ImportBatch>>(one(batchId))).data

/** Answers the import as it is now: another kind brings its own columns, and a grade column the values in it. */
export const updateSheet = async (batchId: string, sheetId: string, patch: SheetPatch, options: { keepalive?: boolean } = {}): Promise<ImportBatch> =>
  (await apiClient<Envelope<ImportBatch>>(`${one(batchId)}/sheets/${encodeURIComponent(sheetId)}`, { method: 'PATCH', body: patch, ...options })).data

/** What would come in. Changes nothing. */
export const checkBatch = (batchId: string) => post<ImportCheck>(`${one(batchId)}/check`)

/** `checkToken` is the last check's. 409 CHECK_AGAIN when anything it said has changed. */
export const applyBatch = (batchId: string, options: { checkToken: string; fillBlanks: boolean }) => post<ImportApplied>(`${one(batchId)}/apply`, options)

/** Emails the staff this import made who have no invitation yet. The server waits 0.6 s between two, so this can take a while. */
export const sendBatchInvites = (batchId: string) => post<ImportInvites>(`${one(batchId)}/invites`)

export const undoBatch = (batchId: string) => post<ImportUndone>(`${one(batchId)}/undo`)

/** A draft only. */
export const deleteBatch = (batchId: string) => apiClient<Envelope<unknown>>(one(batchId), { method: 'DELETE' })

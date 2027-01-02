import apiClient from './apiClient';
import type {
  MappingResponse,
  MappingToSave,
  SaveMappingResponse,
  ImportPreviewResponse,
  ImportExecuteResponse,
  ImportRequestBody,
  UndoInfoResponse,
  UndoImportResponse,
} from './types/registrationImport';
import type { AcceptDone, AcceptOptions, AcceptPreview, AcceptRequest } from './types/registrationAccept';

// ─── Field mapping ──────────────────────────────────────────────────

/**
 * The form's saved student-field mapping. When nothing is saved yet the
 * backend returns a label-derived suggestion with `isSuggested: true`.
 */
export const getMapping = (formId: string) =>
  apiClient<MappingResponse>(`/registration/forms/${formId}/import/mapping`);

/** Replaces the form's whole mapping, creating any new custom fields it describes in the same save. */
export const saveMapping = (formId: string, mappings: MappingToSave[]) =>
  apiClient<SaveMappingResponse>(`/registration/forms/${formId}/import/mapping`, {
    method: 'PUT',
    body: { mappings },
  });

// ─── Preview / execute ──────────────────────────────────────────────

/** Dry run: classifies the scope into create/update/skip. Writes nothing. */
export const previewImport = (formId: string, body: ImportRequestBody) =>
  apiClient<ImportPreviewResponse>(`/registration/forms/${formId}/import/preview`, {
    method: 'POST',
    body,
  });

/**
 * Runs the import. The server re-derives the classification from current data,
 * so only the admin's decisions travel from the preview to here.
 */
export const executeImport = (formId: string, body: ImportRequestBody) =>
  apiClient<ImportExecuteResponse>(`/registration/forms/${formId}/import/execute`, {
    method: 'POST',
    body,
  });

// ─── Accept ─────────────────────────────────────────────────────────

/** What accepting these responses would do. Writes nothing. */
export const previewAccept = (formId: string, body: AcceptRequest) =>
  apiClient<{ status: string; data: AcceptPreview }>(`/registration/forms/${formId}/accept/preview`, { method: 'POST', body });

/** Makes the students, and marks the responses accepted. Emails nobody: `invite` says whom the page may invite next. */
export const acceptResponses = (formId: string, body: AcceptRequest & { options: AcceptOptions }) =>
  apiClient<{ status: string; data: AcceptDone }>(`/registration/forms/${formId}/accept`, { method: 'POST', body });

// ─── Undo ───────────────────────────────────────────────────────────

/** What undoing would do, including whether deleting the student is safe. */
export const getUndoInfo = (submissionId: string) =>
  apiClient<UndoInfoResponse>(`/registration/submissions/${submissionId}/import/undo`);

export const undoImport = (submissionId: string, deleteStudent: boolean) =>
  apiClient<UndoImportResponse>(`/registration/submissions/${submissionId}/import/undo`, {
    method: 'POST',
    body: { deleteStudent },
  });

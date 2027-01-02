// src/lib/formFiles.ts
// Files on a form: what may be added, how each upload stands, and which ones
// staff can open in the viewer. Pure; the server checks everything again.
import type { FormField, SubmissionFile, UploadRules } from '@/services/types/registration'

export type UploadStatus = 'waiting' | 'uploading' | 'done' | 'failed'

export interface UploadItem {
  /** This page's own id for the row. */
  id: string
  fieldId: string
  /** Whose answer it is on the page (slotOf in familyForm.ts): the question's id, or a child's and the question's. */
  slot: string
  name: string
  size: number
  status: UploadStatus
  /** 0 to 1. */
  progress: number
  error: string | null
  /** False when trying again can't help (the wrong kind of file, too large). */
  canRetry: boolean
  fileId: string | null
  secret: string | null
}

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`
}

const extensionOf = (name: string): string => /\.[a-z0-9]+$/i.exec(name)?.[0].toLowerCase() ?? ''

/** Why a picked file can't be sent, or null. */
export function fileProblem(file: { name: string; size: number; type?: string | null }, rules: UploadRules): string | null {
  const ext = extensionOf(file.name)
  // A phone's photo can come without an extension; the server names it from its type.
  if (ext ? !rules.accept.includes(ext) : !/^(image\/|application\/pdf)/.test(file.type ?? '')) {
    return 'This kind of file can’t be sent. Use a PDF, a photo, or a Word, Excel or similar document.'
  }
  if (file.size === 0) return 'This file is empty.'
  if (file.size > rules.maxBytes) return `This file is ${formatBytes(file.size)}. The largest is ${formatBytes(rules.maxBytes)}.`
  return null
}

/** Why a file question isn't ready to send, or null. */
export function uploadsProblem(field: Pick<FormField, 'isRequired'>, items: UploadItem[]): string | null {
  if (items.some((i) => i.status === 'failed')) return 'Some files didn’t upload. Try them again or remove them.'
  if (items.some((i) => i.status !== 'done')) return 'Wait for your files to finish uploading.'
  if (field.isRequired && items.length === 0) return 'Add at least one file'
  return null
}

/** What the answers carry for a file question. */
export const uploadedFiles = (items: UploadItem[]): { fileId: string; secret: string }[] =>
  items.flatMap((i) => (i.status === 'done' && i.fileId && i.secret ? [{ fileId: i.fileId, secret: i.secret }] : []))

const VIEWABLE = ['.pdf', '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.heic', '.heif']
export const isHeic = (name: string): boolean => ['.heic', '.heif'].includes(extensionOf(name))
/** Whether the viewer can show it. Anything else (Word, a TIFF scan) downloads. */
export const canOpen = (file: Pick<SubmissionFile, 'fileName'>): boolean => VIEWABLE.includes(extensionOf(file.fileName))

/** Files (or signatures) whose question was since taken off the form: still shown, under the question's old name. */
export function fromRemovedFields<T extends { fieldId: string; fieldLabel: string }>(rows: T[], fields: Pick<FormField, 'fieldId'>[]): { fieldId: string; label: string; rows: T[] }[] {
  const known = new Set(fields.map((f) => f.fieldId))
  const groups = new Map<string, { fieldId: string; label: string; rows: T[] }>()
  for (const row of rows) {
    if (known.has(row.fieldId)) continue
    const group = groups.get(row.fieldId) ?? { fieldId: row.fieldId, label: row.fieldLabel, rows: [] }
    group.rows.push(row)
    groups.set(row.fieldId, group)
  }
  return [...groups.values()]
}

// ─── Filters ──────────────────────────────────────────────────────────

/** Filter values the server reads as "answered" and "not answered" for a file or signature question. */
export const GIVEN = '__given__'
export const MISSING = '__missing__'

/** The set choices a question is filtered by, or null when it is a "contains" box only. */
export function filterChoices(field: Pick<FormField, 'fieldType' | 'options'>): { value: string; label: string }[] | null {
  if (field.fieldType === 'file') return [{ value: GIVEN, label: 'Has a file' }, { value: MISSING, label: 'No file' }]
  if (field.fieldType === 'signature') return [{ value: GIVEN, label: 'Signed' }, { value: MISSING, label: 'Not signed' }]
  if (field.fieldType === 'checkbox' && !field.options?.length) return [{ value: 'Yes', label: 'Ticked' }, { value: 'No', label: 'Not ticked' }]
  if (['select', 'radio', 'checkbox'].includes(field.fieldType)) return (field.options ?? []).map((o) => ({ value: o, label: o }))
  return null
}

/** A filter value in words. */
export const filterValueLabel = (field: Pick<FormField, 'fieldType' | 'options'> | undefined, value: string): string =>
  (field && filterChoices(field)?.find((c) => c.value === value)?.label) || value

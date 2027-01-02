// Notes and incidents about students (/api/student-notes), and the parent's side of them.

import apiClient from './apiClient'
import type { FamilySharing, IncidentType, NoteDraft, NoteFilters, NotePage, NotesSetup, SchoolNote, StudentNote } from './types/studentNotes'

const call = async <T>(path: string, method = 'GET', body?: unknown): Promise<T> =>
  (await apiClient<{ data: T }>(path, { method, ...(body !== undefined && { body }) } as Parameters<typeof apiClient>[1])).data
const PATH = '/student-notes'

export const noteQuery = (filters: Partial<NoteFilters>, page = 1): string => {
  const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][])
  if (page > 1) params.set('page', String(page))
  return params.toString()
}

export const getNotesSetup = () => call<NotesSetup>(`${PATH}/setup`)
export const listNotes = (filters: Partial<NoteFilters>, page = 1) => call<NotePage>(`${PATH}?${noteQuery(filters, page)}`)
export const getStudentNotes = (studentId: string) => call<StudentNote[]>(`${PATH}/student/${studentId}`)
export const getNote = (noteId: string) => call<StudentNote>(`${PATH}/${noteId}`)
export const createNote = (draft: NoteDraft) => call<StudentNote>(PATH, 'POST', draft)
/** Refused (409 `CHANGED_SINCE`) when somebody else changed it since `was` was read. */
export const updateNote = (was: Pick<StudentNote, 'noteId' | 'updatedAt'>, draft: NoteDraft) => call<StudentNote>(`${PATH}/${was.noteId}`, 'PATCH', { ...draft, updatedAt: was.updatedAt })
export const removeNote = (noteId: string) => call<{ noteId: string }>(`${PATH}/${noteId}`, 'DELETE')
export const closeIncident = (noteId: string) => call<StudentNote>(`${PATH}/${noteId}/close`, 'POST')
export const reopenIncident = (noteId: string) => call<StudentNote>(`${PATH}/${noteId}/reopen`, 'POST')

/** `told`: how many guardians' addresses an email is on its way to (0 when only the words changed). */
export const shareWithFamily = (noteId: string, studentId: string, text: string, confirmed = false) =>
  call<{ note: StudentNote; told: number }>(`${PATH}/${noteId}/students/${studentId}/family`, 'PUT', { text, ...(confirmed && { confirmed }) })
export const stopSharing = (noteId: string, studentId: string) => call<{ note: StudentNote }>(`${PATH}/${noteId}/students/${studentId}/family`, 'DELETE')

export const saveNotesSettings = (patch: { familySharing?: FamilySharing; tellOffice?: boolean }) =>
  call<{ familySharing: FamilySharing; tellOffice: boolean }>(`${PATH}/settings`, 'PUT', patch)
// Every change to the kinds of incident answers the whole list.
export const addIncidentType = (label: string) => call<IncidentType[]>(`${PATH}/types`, 'POST', { label })
export const updateIncidentType = (typeId: string, patch: { label?: string; retired?: boolean }) => call<IncidentType[]>(`${PATH}/types/${typeId}`, 'PATCH', patch)
export const orderIncidentTypes = (typeIds: string[]) => call<IncidentType[]>(`${PATH}/types/order`, 'PUT', { typeIds })
export const deleteIncidentType = (typeId: string) => call<IncidentType[]>(`${PATH}/types/${typeId}`, 'DELETE')

/** Saves every note and incident that matches as a CSV file. Holders of `student_notes` only. */
export const downloadNotes = async (filters: Partial<NoteFilters>): Promise<void> => {
  const token = localStorage.getItem('auth_token')
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${PATH}/export.csv?${noteQuery(filters)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!response.ok) throw new Error('The list could not be exported.')
  const url = window.URL.createObjectURL(await response.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = 'notes_and_incidents.csv'
  a.click()
  window.URL.revokeObjectURL(url)
}

// ── Parents ──
export const getSchoolNotes = () => call<SchoolNote[]>('/parent-portal/notes')
/** Says which words were read: refused (409 `WORDS_CHANGED`) when the school has changed them since. */
export const markSchoolNoteSeen = (note: Pick<SchoolNote, 'noteId' | 'rowId' | 'sharedAt' | 'changedAt'>) =>
  call<{ seenAt: string }>(`/parent-portal/notes/${note.noteId}/${note.rowId}/seen`, 'POST', { readAt: note.changedAt ?? note.sharedAt })

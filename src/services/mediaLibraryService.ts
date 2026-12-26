// services/mediaLibraryService.ts
// The Media Library's API. Files themselves never go through it: it hands out
// links, and the device talks to storage directly.

import apiClient from './apiClient'
import type {
  MediaAction, MediaDone, MediaDownload, MediaFolder, MediaItem, MediaLibraryStatus, MediaLink, MediaPage, MediaPerson, MediaQuery, MediaSummary, MediaTarget,
  MediaTrash, MediaUndone, MediaUploadStart,
} from './types/mediaLibrary'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/media-library'
const read = async <T>(path: string): Promise<T> => (await apiClient<Envelope<T>>(`${base}${path}`)).data
const send = async <T>(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> =>
  (await apiClient<Envelope<T>>(`${base}${path}`, { method, body })).data

export const getMediaStatus = () => read<MediaLibraryStatus | { enabled: false }>('/status')

export const listMediaFolders = () => read<MediaFolder[]>('/folders')
export const createMediaFolder = (name: string, parentId: string | null) => send<MediaFolder>('/folders', 'POST', { name, parentId })
export const updateMediaFolder = (folderId: string, patch: { name?: string; parentId?: string | null }) =>
  send<MediaFolder & { changeId: string | null }>(`/folders/${folderId}`, 'PATCH', patch)
/** The folders of a folder being uploaded, made where they aren't there yet: an id for each path, in order. */
export const ensureMediaFolders = async (parentId: string | null, paths: string[][]) =>
  (await send<{ folderIds: string[] }>('/folders/ensure', 'POST', { parentId, paths })).folderIds

/** Which files a place holds, as the server reads it. */
const placeParams = (query: Pick<MediaQuery, 'view' | 'folder' | 'q' | 'type' | 'by'>) => {
  const params = new URLSearchParams()
  if (query.view) params.set('view', query.view)
  else if (query.q) params.set('q', query.q)
  else if (query.folder) params.set('folder', query.folder)
  if (query.type) params.set('type', query.type)
  if (query.by) params.set('by', query.by)
  return params
}
export const listMediaItems = (query: MediaQuery, cursor: string | null = null, limit?: number) => {
  const params = placeParams(query)
  params.set('sort', query.sort)
  params.set('dir', query.dir)
  if (limit) params.set('limit', String(limit))
  if (cursor) params.set('cursor', cursor)
  return read<MediaPage>(`/items?${params}`)
}
export const listMediaPeople = () => read<MediaPerson[]>('/people')
export const updateMediaItem = (itemId: string, patch: { name?: string; caption?: string; takenAt?: string | null; takenOffset?: number | null }) =>
  send<MediaItem & { changeId: string | null }>(`/items/${itemId}`, 'PATCH', patch)
/** `view`: what the viewer shows. `original`: the untouched file. */
export const getMediaLink = (itemId: string, of: 'view' | 'original') => read<MediaLink>(`/items/${itemId}/link?of=${of}`)
export const getMediaLinks = (itemIds: string[]) => send<MediaLink[]>('/links', 'POST', { itemIds })

export interface StartMediaUpload {
  clientKey: string
  folderId: string | null
  fileName: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
  takenAt: string | null
  takenOffset: number | null
  copies: { view: number; thumb: number } | null
}
export const startMediaUpload = (body: StartMediaUpload) => send<MediaUploadStart>('/items', 'POST', body)
export const finishMediaUpload = (itemId: string) => send<MediaItem>(`/items/${itemId}/finish`, 'POST')
export const cancelMediaUpload = (itemId: string) => send<null>(`/items/${itemId}/upload`, 'DELETE')
export const startMediaPreview = (itemId: string, copies: { view: number; thumb: number }) =>
  send<MediaUploadStart>(`/items/${itemId}/preview`, 'POST', { copies })
export const finishMediaPreview = (itemId: string, paths: { view: string; thumb: string }) =>
  send<MediaItem>(`/items/${itemId}/preview/finish`, 'POST', { paths })
/** The keys of the files already in the folder: same name, size and date taken. */
export const findMediaDuplicates = (
  folderId: string | null,
  files: { key: string; name: string; mimeType: string; sizeBytes: number; takenAt: string | null }[],
) => send<string[]>('/duplicates', 'POST', { folderId, files })

/** "Select all": what the whole place comes to now. */
export const countMediaPlace = (place: Pick<MediaQuery, 'view' | 'folder' | 'q' | 'type' | 'by'>) => read<MediaSummary>(`/selection?all=1&${placeParams(place)}`)
/** What some folders hold, with everything inside them. */
export const countMediaFolders = (folderIds: string[]) => read<MediaSummary>(`/selection?folders=${folderIds.join(',')}`)
export const listMediaDownload = (target: MediaTarget) => send<MediaDownload[]>('/manifest', 'POST', target)

/** One request however many files; `newFolder` makes the folder and moves into it. */
export const actOnMedia = (action: MediaAction, target: MediaTarget, to: { toFolderId?: string | null; newFolder?: { name: string; parentId: string | null } } = {}) =>
  send<MediaDone>('/actions', 'POST', { action, ...target, ...to })
export const undoMediaChange = (changeId: string) => send<MediaUndone>(`/changes/${changeId}/undo`, 'POST')
export const getMediaTrash = (before: string | null = null) => read<MediaTrash>(`/trash${before ? `?before=${encodeURIComponent(before)}` : ''}`)
/** Only what was there at `asOf`, the moment it was counted. */
export const emptyMediaTrash = (asOf: string) => send<{ files: number }>(`/trash?asOf=${encodeURIComponent(asOf)}`, 'DELETE')

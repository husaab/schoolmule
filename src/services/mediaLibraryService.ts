// services/mediaLibraryService.ts
// The Media Library's API. Files themselves never go through it: it hands out
// links, and the device talks to storage directly.

import apiClient from './apiClient'
import type {
  MediaAction, MediaFolder, MediaItem, MediaLibraryStatus, MediaLink, MediaPage, MediaPerson, MediaQuery, MediaTrash, MediaUploadStart,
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
  send<MediaFolder>(`/folders/${folderId}`, 'PATCH', patch)

export const listMediaItems = (query: MediaQuery, cursor: string | null = null) => {
  const params = new URLSearchParams({ sort: query.sort, dir: query.dir })
  if (query.q) params.set('q', query.q)
  else if (query.folder) params.set('folder', query.folder)
  if (query.type) params.set('type', query.type)
  if (query.by) params.set('by', query.by)
  if (cursor) params.set('cursor', cursor)
  return read<MediaPage>(`/items?${params}`)
}
export const listMediaPeople = () => read<MediaPerson[]>('/people')
export const updateMediaItem = (itemId: string, patch: { name?: string; caption?: string; takenAt?: string | null; takenOffset?: number | null }) =>
  send<MediaItem>(`/items/${itemId}`, 'PATCH', patch)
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

export const actOnMedia = (action: MediaAction, what: { itemIds?: string[]; folderIds?: string[]; toFolderId?: string | null }) =>
  send<null>('/actions', 'POST', { action, ...what })
export const getMediaTrash = (before: string | null = null) => read<MediaTrash>(`/trash${before ? `?before=${encodeURIComponent(before)}` : ''}`)
export const emptyMediaTrash = () => send<{ files: number }>('/trash', 'DELETE')

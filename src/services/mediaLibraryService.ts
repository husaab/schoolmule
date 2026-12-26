// services/mediaLibraryService.ts
// The Media Library's API. Files themselves never go through it: it hands out
// links, and the device talks to storage directly.

import apiClient from './apiClient'
import type {
  MediaAction, MediaDone, MediaDownload, MediaFolder, MediaItem, MediaLevel, MediaLibraryOff, MediaLibraryStatus, MediaLink, MediaOpened, MediaPage, MediaPerson, MediaQuery,
  MediaSharing, MediaStaff, MediaSummary, MediaTarget,
  MediaTrash, MediaUndone, MediaUploadStart,
} from './types/mediaLibrary'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/media-library'
const read = async <T>(path: string): Promise<T> => (await apiClient<Envelope<T>>(`${base}${path}`)).data
const send = async <T>(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> =>
  (await apiClient<Envelope<T>>(`${base}${path}`, { method, body })).data

export const getMediaStatus = () => read<MediaLibraryStatus | MediaLibraryOff>('/status')

export const listMediaFolders = () => read<MediaFolder[]>('/folders')
export const createMediaFolder = (name: string, parentId: string | null) => send<MediaFolder>('/folders', 'POST', { name, parentId })
export const updateMediaFolder = (folderId: string, patch: { name: string }) =>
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
  if (query.sort !== 'shared') params.set('sort', query.sort)
  params.set('dir', query.dir)
  if (limit) params.set('limit', String(limit))
  if (cursor) params.set('cursor', cursor)
  return read<MediaPage>(`/items?${params}`)
}
/** Some files as they are now, at most 50. */
export const lookAtMediaItems = (itemIds: string[]) => read<MediaItem[]>(`/items/look?ids=${itemIds.join(',')}`)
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
/** Prepares a video again after it couldn't be made ready to play. */
export const retryMediaVideo = (itemId: string) => send<MediaItem>(`/items/${itemId}/retry-video`, 'POST')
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

/**
 * One request however many files; `newFolder` makes the folder and moves into it.
 * A move that changes who can see something answers WHO_CAN_SEE until `confirmed`.
 */
export const actOnMedia = (action: MediaAction, target: MediaTarget, to: { toFolderId?: string | null; newFolder?: { name: string; parentId: string | null }; confirmed?: boolean } = {}) =>
  send<MediaDone>('/actions', 'POST', { action, ...target, ...to })
export const undoMediaChange = (changeId: string) => send<MediaUndone>(`/changes/${changeId}/undo`, 'POST')
export const getMediaTrash = (before: string | null = null) => read<MediaTrash>(`/trash${before ? `?before=${encodeURIComponent(before)}` : ''}`)
/** Only what was there at `asOf`, the moment it was counted. */
export const emptyMediaTrash = (asOf: string) => send<{ files: number }>(`/trash?asOf=${encodeURIComponent(asOf)}`, 'DELETE')

// ─── Sharing ───

export const listMediaStaff = () => read<MediaStaff[]>('/staff')
export const getMediaSharing = (target: MediaTarget) => send<MediaSharing>('/sharing/look', 'POST', target)
/** Gives access and tells each person once. */
export const shareMedia = (target: MediaTarget, share: { userIds: string[]; everyone: boolean; level: MediaLevel; message: string }) =>
  send<{ window: MediaSharing; people: number; left: number }>('/sharing/add', 'POST', { ...target, ...share })
/** `userId` null is all staff; `level` null takes the access away. */
export const changeMediaAccess = (target: MediaTarget, userId: string | null, level: MediaLevel | null) =>
  send<{ window: MediaSharing }>('/sharing/change', 'POST', { ...target, userId, level })
/** Whether the link works for any staff member, or only for the people added. */
export const setMediaLink = (target: MediaTarget, open: boolean) => send<{ window: MediaSharing }>('/sharing/link', 'POST', { ...target, open })
/** Off this person's own Shared with me; nobody else's changes. */
export const hideSharedMedia = async (target: MediaTarget) => (await send<{ ids: string[] }>('/shared/hide', 'POST', target)).ids
export const unhideSharedMedia = (ids: string[]) => send<null>('/shared/unhide', 'POST', { ids })
/** Looking changes nothing; entering keeps the access that a link for any staff member gives. */
export const lookAtMediaLink = (link: { folder: string } | { file: string }) => read<MediaOpened>(`/open?${new URLSearchParams(link)}`)
export const enterMediaLink = (link: { folder: string } | { file: string }) => send<MediaOpened>('/open', 'POST', link)

// services/mediaAlbumsService.ts
// Sharing a folder with families. For people who manage the library, at a
// school where it is switched on.

import apiClient from './apiClient'
import type { AlbumAudience, AlbumAudienceOptions, AlbumFamilies, AlbumLook, AlbumPage, AlbumShare, AlbumState, AlbumText } from './types/mediaLibrary'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/media-library/albums'
const read = async <T>(path: string): Promise<T> => (await apiClient<Envelope<T>>(`${base}${path}`)).data
const send = async <T>(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> =>
  (await apiClient<Envelope<T>>(`${base}${path}`, { method, body })).data

export const getAlbumAudience = () => read<AlbumAudienceOptions>('/audience')
export const countAlbumFamilies = (audience: AlbumAudience) => send<AlbumFamilies>('/families', 'POST', audience)

const sub = (withSubfolders?: boolean) => (withSubfolders === undefined ? '' : withSubfolders ? '1' : '0')
/** Changes nothing: what the folder holds, and the album as it is or last was. */
export const lookAtAlbum = (folderId: string, withSubfolders?: boolean) =>
  read<AlbumLook>(`/${folderId}${withSubfolders === undefined ? '' : `?sub=${sub(withSubfolders)}`}`)
export const listAlbumItems = (folderId: string, query: { state?: AlbumState; withSubfolders?: boolean; cursor?: string | null }) => {
  const params = new URLSearchParams()
  if (query.state) params.set('state', query.state)
  if (query.withSubfolders !== undefined) params.set('sub', sub(query.withSubfolders))
  if (query.cursor) params.set('cursor', query.cursor)
  return read<AlbumPage>(`/${folderId}/items?${params}`)
}
/** What had arrived by `asOf`, less `hideIds` and less what was hidden before, unless in `showIds`. Anything newer waits for a yes. */
export const shareAlbum = (folderId: string, album: AlbumShare) => send<AlbumLook>(`/${folderId}`, 'POST', album)
export const updateAlbum = (folderId: string, patch: Partial<AlbumText & AlbumAudience & { withSubfolders: boolean }>) => send<AlbumLook>(`/${folderId}`, 'PATCH', patch)
/** Some items, or everything that was waiting at `asOf`. */
export const reviewAlbum = (folderId: string, state: 'shown' | 'hidden', which: { itemIds: string[] } | { all: true; asOf: string }) =>
  send<AlbumLook>(`/${folderId}/review`, 'POST', { state, ...which })
/** Once a day at most (409 TOLD_TODAY), and only when there is something new (409 NOTHING_NEW). */
export const tellAlbumFamilies = (folderId: string) => send<AlbumLook>(`/${folderId}/tell`, 'POST')
export const stopAlbum = (folderId: string) => send<AlbumLook>(`/${folderId}`, 'DELETE')

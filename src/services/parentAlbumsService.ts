// services/parentAlbumsService.ts
// Photo albums the school shared with this parent's children. Every call is
// checked again, so an album that was stopped answers ALBUM_GONE at once.

import apiClient from './apiClient'
import type { ParentAlbum, ParentAlbumLink, ParentAlbumPage } from './types/parentAlbums'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/parent-portal/albums'
const read = async <T>(path: string): Promise<T> => (await apiClient<Envelope<T>>(`${base}${path}`)).data

export const listParentAlbums = () => read<ParentAlbum[]>('')
export const openParentAlbum = (albumId: string, cursor: string | null = null) =>
  read<ParentAlbumPage>(`/${encodeURIComponent(albumId)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)
/** `view`: what the viewer shows. `download`: the one to keep, without where it was taken. Never the original. */
export const getParentAlbumLink = (albumId: string, itemId: string, of: 'view' | 'download') =>
  read<ParentAlbumLink>(`/${encodeURIComponent(albumId)}/items/${encodeURIComponent(itemId)}/link?of=${of}`)

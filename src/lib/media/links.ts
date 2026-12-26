// src/lib/media/links.ts
// A copied link: /media-library/open?folder= or ?file=. It holds an id and
// nothing else; the server decides who it opens for. The same on the web and
// in the app. Pure.

import type { MediaOpened } from '@/services/types/mediaLibrary'
import { TOP } from './library'

export type MediaLinkTo = { folder: string } | { file: string }

export const mediaLinkPath = (to: MediaLinkTo): string => `/media-library/open?${new URLSearchParams(to)}`

export function readMediaLink(get: (key: string) => string | null): MediaLinkTo | null {
  const [folder, file] = [get('folder'), get('file')]
  return file ? { file } : folder ? { folder } : null
}

/** The library where the folder or file is, with the file opened. */
export function openedPath({ folderId, itemId, atTop }: MediaOpened): string {
  const params = new URLSearchParams(folderId ? { folder: folderId } : atTop ? { folder: TOP } : { view: 'shared' })
  if (itemId) { params.set('show', itemId); params.set('open', '1') }
  return `/media-library?${params}`
}

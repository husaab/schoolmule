// src/lib/media/makePreview.ts (browser only)
// "Make preview" for a photo that was added without one: this browser fetches
// the original, draws the two copies and sends them.

import { finishMediaPreview, getMediaLink, startMediaPreview } from '@/services/mediaLibraryService'
import type { MediaItem } from '@/services/types/mediaLibrary'
import { makeCopies } from './copies'
import { sendObject } from './sendObject'

export async function makePreview(item: MediaItem): Promise<MediaItem | null> {
  const response = await fetch((await getMediaLink(item.itemId, 'original')).url)
  if (!response.ok) throw new Error('The photo couldn’t be fetched. Try again.')
  const { copies } = await makeCopies(await response.blob(), item.name)
  if (!copies) throw new Error('This browser can’t open this kind of photo. Try on another device.')
  const start = await startMediaPreview(item.itemId, { view: copies.view.bytes, thumb: copies.thumb.bytes })
  if (!start.paths) return null
  for (const part of ['view', 'thumb'] as const) {
    const ticket = start.uploads[part]
    if (ticket && !ticket.stored) {
      await sendObject({ id: `${item.itemId}:${part}`, body: copies[part].body, ticket, onProgress: () => {}, signal: new AbortController().signal })
    }
  }
  return finishMediaPreview(item.itemId, start.paths)
}

// src/lib/media/download.ts (browser only)
// Saving originals, byte for byte: one as it is, several as a zip built here
// from files fetched one after another, in their folders. Nothing passes through SchoolMule's
// server. A big selection becomes a few zips, since each is built in memory.

import { saveBlob } from '@/lib/pdfDownload'
import { getMediaLink, getMediaLinks } from '@/services/mediaLibraryService'
import type { MediaDownload } from '@/services/types/mediaLibrary'
import { freeName, zipParts } from './library'

/** Links last ten minutes, so they are asked for a few at a time. */
const LINKS_AT_ONCE = 10

async function fetchFile(url: string, signal?: AbortSignal): Promise<Blob> {
  for (let tries = 1; ; tries += 1) {
    try {
      const response = await fetch(url, { signal })
      if (response.ok) return await response.blob()
      // Not there, or not allowed: asking again won't change that.
      if (response.status < 500 && response.status !== 429) tries = 3
      throw new Error(`Storage answered ${response.status}`)
    } catch (err) {
      if (signal?.aborted || tries >= 3) throw err
      await new Promise((resolve) => setTimeout(resolve, 1000 * tries))
    }
  }
}

export async function downloadOne(itemId: string): Promise<void> {
  const link = await getMediaLink(itemId, 'original')
  saveBlob(await fetchFile(link.url), link.name)
}

export interface DownloadResult { saved: number; missing: string[] }

/** `onProgress(done)` after each file. Files that can't be fetched are named in `missing`; the rest are saved. */
export async function downloadZip(items: MediaDownload[], onProgress: (done: number) => void, signal: AbortSignal): Promise<DownloadResult> {
  const { default: JSZip } = await import('jszip')
  const parts = zipParts(items)
  const missing: string[] = []
  let done = 0
  for (const [i, part] of parts.entries()) {
    const zip = new JSZip()
    // Names are only taken once within one folder of the zip.
    const used = new Map<string, Set<string>>()
    const nameOf = (item: MediaDownload, name: string) => {
      const folder = item.path.map((p) => p.replace(/[\\/:*?"<>|]/g, '-')).join('/')
      if (!used.has(folder)) used.set(folder, new Set())
      return `${folder && `${folder}/`}${freeName(name, used.get(folder)!)}`
    }
    for (let at = 0; at < part.length; at += LINKS_AT_ONCE) {
      const batch = part.slice(at, at + LINKS_AT_ONCE)
      const links = new Map((await getMediaLinks(batch.map((item) => item.itemId))).map((l) => [l.itemId, l]))
      for (const item of batch) {
        if (signal.aborted) throw new DOMException('Stopped', 'AbortError')
        const link = links.get(item.itemId)
        try {
          if (!link) throw new Error('Gone')
          const file = await fetchFile(link.url, signal)
          zip.file(nameOf(item, link.name), file)
        } catch (err) {
          if (signal.aborted) throw err
          missing.push(item.name)
        }
        onProgress((done += 1))
      }
    }
    // Photos don't get smaller: stored as they are, which is also much quicker.
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError')
    if (used.size > 0) saveBlob(await zip.generateAsync({ type: 'blob', compression: 'STORE' }), parts.length > 1 ? `Media Library ${i + 1} of ${parts.length}.zip` : 'Media Library.zip')
  }
  return { saved: items.length - missing.length, missing }
}

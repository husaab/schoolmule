// src/store/useMediaUploadsStore.ts
// The Media Library's uploads in this tab. Kept outside the page, so they go
// on while the person looks at something else in SchoolMule; closing the tab
// stops them (UploadTray warns first).

import { createUploadQueue } from '@/lib/media/uploadQueue'
import { makeCopies } from '@/lib/media/copies'
import { readPhotoDate } from '@/lib/media/exif'
import { sendObject } from '@/lib/media/sendObject'

export const newKey = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Plain http on a local network has no randomUUID.
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const pictures = new Map<string, string>()

export const useMediaUploadsStore = createUploadQueue<File, Blob>({
  newKey,
  readDate: (file) => readPhotoDate(async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()), file.size),
  prepare: (file) => makeCopies(file, file.name),
  original: (file) => file,
  picture: (key, thumb) => {
    const url = URL.createObjectURL(thumb)
    const old = pictures.get(key)
    if (old) URL.revokeObjectURL(old)
    pictures.set(key, url)
    return url
  },
  release: (key) => {
    const url = pictures.get(key)
    pictures.delete(key)
    // The list may still be showing it for a moment.
    if (url) setTimeout(() => URL.revokeObjectURL(url), 5000)
  },
  send: sendObject,
  untilOnline: (signal) => new Promise((resolve) => {
    if (navigator.onLine !== false || signal.aborted) return resolve()
    const go = () => {
      window.removeEventListener('online', go)
      resolve()
    }
    window.addEventListener('online', go)
    signal.addEventListener('abort', go, { once: true })
  }),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
})

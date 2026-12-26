// src/lib/media/uploadQueue.ts
// The list of files on their way into the Media Library, the same on the web
// and in the app: a few at a time, each with its own progress, Cancel and Try
// again. What differs per device (reading a file, making the copies, sending
// one object, waiting for the network) is handed in as a `QueueDevice`.
//
// Every file gets a key when it is picked and keeps it: asking the server
// again with the same key gives the same place, and whatever already arrived
// is not sent twice. So a dropped connection, or the app coming back, picks up
// where it was without making a second copy.

import { create } from 'zustand'
import { isApiError } from '@/services/apiClient'
import { cancelMediaUpload, findMediaDuplicates, finishMediaUpload, startMediaUpload } from '@/services/mediaLibraryService'
import type { MediaItem, MediaLibraryStatus, MediaPart, MediaTicket } from '@/services/types/mediaLibrary'
import type { PhotoDate } from './exif'
import { isPhotoFile, pickProblem, sameFileKey } from './library'

export type UploadStatus = 'checking' | 'duplicate' | 'waiting' | 'preparing' | 'uploading' | 'done' | 'failed'

export interface UploadRow {
  key: string
  name: string
  size: number
  type: string
  folderId: string | null
  /** "Trips / Zoo", for the list. */
  folderLabel: string
  takenAt: string | null
  takenOffset: number | null
  status: UploadStatus
  /** 0 to 1. */
  progress: number
  error: string | null
  /** False when trying again can't help: the wrong kind of file, too large. */
  canRetry: boolean
  itemId: string | null
  /** It is in the library, but the picture couldn't be made. */
  noPreview: boolean
  /** A small picture for the list, once there is one. */
  thumb: string | null
}

export interface PickedFile { name: string; size: number; type?: string | null }

/** The two copies of a photo, ready to send. */
export interface Copies<B> { view: { body: B; bytes: number }; thumb: { body: B; bytes: number } }
export interface Prepared<B> { width: number | null; height: number | null; copies: Copies<B> | null }

export interface QueueDevice<F extends PickedFile, B> {
  newKey: () => string
  readDate: (file: F) => Promise<PhotoDate>
  /** Never throws: a photo that can't be drawn has `copies: null`. */
  prepare: (file: F, key: string) => Promise<Prepared<B>>
  original: (file: F) => B
  /** An address that shows the thumbnail while the file is on its way. `release` lets go of it. */
  picture?: (key: string, thumb: B) => string | null
  /** Sends one object. Rejects with SendError; `passing` when the network is to blame. */
  send: (what: { id: string; body: B; ticket: Extract<MediaTicket, { stored: false }>; onProgress: (part: number) => void; signal: AbortSignal }) => Promise<void>
  /** Resolves when there is a network, or when stopped. */
  untilOnline: (signal: AbortSignal) => Promise<void>
  wait: (ms: number) => Promise<void>
  /** This file is finished with (in the library, or removed). */
  release?: (key: string, file: F) => void
  /** Called after every change worth keeping over a restart. */
  save?: (rows: { row: UploadRow; file: F }[]) => void
}

export class SendError extends Error {
  passing: boolean
  constructor(message: string, passing: boolean) {
    super(message)
    this.name = 'SendError'
    this.passing = passing
  }
}

const AT_ONCE = 3
const TRIES = 6
const DUPLICATE_BATCH = 500
const DROPPED = 'The connection dropped.'

const ACTIVE: UploadStatus[] = ['checking', 'waiting', 'preparing', 'uploading']
export const isActive = (row: UploadRow): boolean => ACTIVE.includes(row.status)

export interface QueueSummary {
  total: number
  done: number
  failed: number
  active: number
  asking: number
  progress: number
  /** Bytes in all, and gone already. */
  bytes: number
  sent: number
}
export function summarize(rows: UploadRow[]): QueueSummary {
  let bytes = 0
  let sent = 0
  const count = { done: 0, failed: 0, active: 0, asking: 0 }
  for (const row of rows) {
    if (row.status === 'done') count.done += 1
    else if (row.status === 'failed') count.failed += 1
    else if (row.status === 'duplicate') count.asking += 1
    else count.active += 1
    if (row.status === 'failed' || row.status === 'duplicate') continue
    bytes += row.size
    sent += row.size * (row.status === 'done' ? 1 : row.progress)
  }
  return { total: rows.length, ...count, bytes, sent, progress: bytes > 0 ? sent / bytes : 0 }
}

export interface UploadPlace { folderId: string | null; label: string }
export type UploadRules = Pick<MediaLibraryStatus, 'accept' | 'maxFileBytes' | 'maxVideoBytes'>

export interface UploadsState<F extends PickedFile> {
  rows: UploadRow[]
  /** The network is away and something is waiting for it. */
  offline: boolean
  add: (files: F[], to: UploadPlace, rules: UploadRules) => Promise<void>
  /** Files for several folders at once: a whole folder with the ones in it. */
  addAll: (groups: { files: F[]; to: UploadPlace }[], rules: UploadRules) => Promise<void>
  /** One answer for every file that is already there. */
  answerDuplicates: (answer: 'skip' | 'keep') => void
  retry: (key: string) => void
  retryFailed: () => void
  /** Cancel or take off the list. A file already in the library stays there. */
  remove: (key: string) => void
  clearDone: () => void
  /** Signing out, or another account. */
  stopAll: () => void
  /** The rows a restarted app kept. */
  restore: (saved: { row: UploadRow; file: F }[]) => void
  /** Called with each file as it lands in the library. */
  onAdded: (listener: (item: MediaItem) => void) => () => void
}

export function createUploadQueue<F extends PickedFile, B>(device: QueueDevice<F, B>) {
  const files = new Map<string, F>()
  const stops = new Map<string, AbortController>()
  const listeners = new Set<(item: MediaItem) => void>()
  let running = 0
  // Photos are drawn one at a time: three at once can use up a phone's memory.
  let drawing: Promise<unknown> = Promise.resolve()

  const store = create<UploadsState<F>>((set, get) => {
    const save = () => device.save?.(get().rows.filter((r) => r.status !== 'done' && files.has(r.key)).map((row) => ({ row, file: files.get(row.key)! })))
    const patch = (key: string, change: Partial<UploadRow>, keep = true) => {
      set((s) => ({ rows: s.rows.map((r) => (r.key === key ? { ...r, ...change } : r)) }))
      if (keep) save()
    }
    const rowOf = (key: string) => get().rows.find((r) => r.key === key)
    const forget = (key: string) => {
      const file = files.get(key)
      files.delete(key)
      if (file) device.release?.(key, file)
    }

    /** Asks until it works: a drop or a busy server passes, a refusal doesn't. A try that got further (`moved`) starts the count again, so a large video outlasts any number of drops. */
    const patiently = async <T,>(ask: () => Promise<T>, signal: AbortSignal, moved: () => boolean): Promise<T> => {
      for (let tries = 1; ; tries += 1) {
        try {
          return await ask()
        } catch (err) {
          if (signal.aborted) throw err
          const passing = isApiError(err) ? err.status === 429 || err.status >= 500 : !(err instanceof SendError) || err.passing
          if (moved()) tries = 1
          if (!passing || tries >= TRIES) throw err
          set({ offline: true })
          await device.untilOnline(signal)
          set({ offline: false })
          if (signal.aborted) throw err
          await device.wait(Math.min(20_000, 1000 * 2 ** (tries - 1)))
        }
      }
    }

    const one = async (key: string) => {
      const file = files.get(key)
      const row = rowOf(key)
      if (!file || !row) return
      const stop = new AbortController()
      stops.set(key, stop)
      const { signal } = stop
      try {
        patch(key, { status: 'preparing', progress: 0, error: null })
        const drawn = isPhotoFile(file)
          ? drawing.then(() => (signal.aborted ? null : device.prepare(file, key)))
          : Promise.resolve(null)
        drawing = drawn.catch(() => null)
        const prepared = await drawn
        if (signal.aborted) return
        const copies = prepared?.copies ?? null
        const total = row.size + (copies ? copies.view.bytes + copies.thumb.bytes : 0)
        if (copies && device.picture) patch(key, { thumb: device.picture(key, copies.thumb.body) }, false)

        // The furthest it has got, in bytes, and at the last look.
        let furthest = 0
        let before = 0
        await patiently(async () => {
          const start = await startMediaUpload({
            clientKey: key, folderId: row.folderId, fileName: row.name, mimeType: row.type, sizeBytes: row.size,
            width: prepared?.width ?? null, height: prepared?.height ?? null, takenAt: row.takenAt, takenOffset: row.takenOffset,
            copies: copies && { view: copies.view.bytes, thumb: copies.thumb.bytes },
          })
          if (signal.aborted) {
            // Cancelled while the place was being made: give it back.
            void cancelMediaUpload(start.itemId).catch(() => {})
            throw new SendError('Stopped', false)
          }
          patch(key, { status: 'uploading', itemId: start.itemId })
          const parts: { part: MediaPart; body: B; bytes: number }[] = [
            { part: 'original', body: device.original(file), bytes: row.size },
            ...(copies ? [{ part: 'view' as const, ...copies.view }, { part: 'thumb' as const, ...copies.thumb }] : []),
          ]
          // Together, so a batch isn't held up by three round trips a photo. All of
          // them settle before a retry: two tries never send the same object at once.
          const sent = new Map<MediaPart, number>()
          const arrived = (part: MediaPart, bytes: number) => {
            sent.set(part, bytes)
            const gone = [...sent.values()].reduce((sum, n) => sum + n, 0)
            furthest = Math.max(furthest, gone)
            if (!signal.aborted) patch(key, { progress: Math.min(0.99, gone / total) }, false)
          }
          const results = await Promise.allSettled(parts.map(async ({ part, body, bytes }) => {
            const ticket = start.uploads[part]
            if (ticket && !ticket.stored) await device.send({ id: `${key}:${part}`, body, ticket, signal, onProgress: (p) => arrived(part, bytes * p) })
            arrived(part, bytes)
          }))
          const lost = results.filter((r) => r.status === 'rejected').map((r) => r.reason as unknown)
          // A refusal says more than a drop.
          if (lost.length) throw lost.find((err) => err instanceof SendError && !err.passing) ?? lost[0]
          const item = await finishMediaUpload(start.itemId)
          patch(key, { status: 'done', progress: 1, noPreview: item.kind === 'photo' && !item.hasPreview, thumb: item.thumbUrl })
          forget(key)
          listeners.forEach((listener) => listener(item))
        }, signal, () => { const on = furthest > before; before = furthest; return on })
      } catch (err) {
        if (signal.aborted) return
        const refused = isApiError(err)
        const message = err instanceof Error && (refused || err instanceof SendError) ? err.message : DROPPED
        const canRetry = !(refused && ['FILE_TYPE', 'FILE_TOO_LARGE', 'FILE_EMPTY', 'FILE_CONTENTS', 'FILE_CHANGED'].includes(err.code ?? ''))
        patch(key, { status: 'failed', error: message, canRetry, progress: 0 })
        // No room for this one is no room for the rest: say so once, on all of them.
        if (refused && (err.code === 'STORAGE_FULL' || err.code === 'MEDIA_LIBRARY_OFF')) {
          set((s) => ({ rows: s.rows.map((r) => (r.status === 'waiting' ? { ...r, status: 'failed', error: message, canRetry: true } : r)) }))
          save()
        }
      } finally {
        if (stops.get(key) === stop) stops.delete(key)
      }
    }

    const run = () => {
      while (running < AT_ONCE) {
        const next = get().rows.find((r) => r.status === 'waiting')
        if (!next) return
        running += 1
        void one(next.key).finally(() => { running -= 1; run() })
      }
    }

    return {
      rows: [],
      offline: false,

      add: (picked, to, rules) => get().addAll([{ files: picked, to }], rules),
      addAll: async (groups, rules) => {
        const batches = groups.map(({ files: picked, to }) => ({
          to,
          rows: picked.map((file): UploadRow => {
            const key = device.newKey()
            const problem = pickProblem(file, rules)
            if (!problem) files.set(key, file)
            return {
              key, name: file.name, size: file.size, type: file.type ?? '', folderId: to.folderId, folderLabel: to.label, takenAt: null, takenOffset: null,
              status: problem ? 'failed' : 'checking', progress: 0, error: problem, canRetry: false, itemId: null, noPreview: false, thumb: null,
            }
          }),
        }))
        // The same files already on their way to the same folder count as duplicates too.
        const seenIn = new Map(batches.map(({ to }) => [to.folderId, new Set(get().rows.filter((r) => r.folderId === to.folderId && r.status !== 'failed').map((r) => sameFileKey(r)))]))
        set((s) => ({ rows: [...s.rows, ...batches.flatMap((b) => b.rows)] }))
        save()
        for (const { to, rows } of batches) {
          const seen = seenIn.get(to.folderId)!
          const good = rows.filter((r) => r.status === 'checking')
          for (let i = 0; i < good.length; i += DUPLICATE_BATCH) {
            const batch = good.slice(i, i + DUPLICATE_BATCH)
            const dates = new Map<string, PhotoDate>()
            for (const row of batch) {
              const file = files.get(row.key)
              if (file && isPhotoFile(file)) dates.set(row.key, await device.readDate(file).catch(() => ({ takenAt: null, takenOffset: null })))
            }
            const dated = batch.map((r) => ({ ...r, ...dates.get(r.key) }))
            // Can't ask right now: go on. The worst case is a second copy, never a lost file.
            const there = new Set(await findMediaDuplicates(to.folderId, dated.map((r) => ({ key: r.key, name: r.name, mimeType: r.type, sizeBytes: r.size, takenAt: r.takenAt }))).catch(() => []))
            const next = new Map(dated.map((r): [string, UploadRow] => {
              const same = sameFileKey(r)
              const duplicate = there.has(r.key) || seen.has(same)
              seen.add(same)
              return [r.key, { ...r, status: duplicate ? 'duplicate' : 'waiting' }]
            }))
            // Only rows still on the list: one may have been taken off meanwhile.
            set((s) => ({ rows: s.rows.map((r) => next.get(r.key) ?? r) }))
            save()
            run()
          }
        }
      },

      answerDuplicates: (answer) => {
        const asked = get().rows.filter((r) => r.status === 'duplicate')
        if (answer === 'skip') {
          asked.forEach((r) => forget(r.key))
          set((s) => ({ rows: s.rows.filter((r) => r.status !== 'duplicate') }))
        } else {
          set((s) => ({ rows: s.rows.map((r) => (r.status === 'duplicate' ? { ...r, status: 'waiting' } : r)) }))
        }
        save()
        run()
      },

      retry: (key) => {
        if (rowOf(key)?.status !== 'failed' || !files.has(key)) return
        patch(key, { status: 'waiting', error: null })
        run()
      },
      retryFailed: () => {
        set((s) => ({ rows: s.rows.map((r) => (r.status === 'failed' && r.canRetry && files.has(r.key) ? { ...r, status: 'waiting', error: null } : r)) }))
        save()
        run()
      },

      remove: (key) => {
        const row = rowOf(key)
        if (!row) return
        stops.get(key)?.abort()
        if (row.itemId && row.status !== 'done') void cancelMediaUpload(row.itemId).catch(() => {})
        set((s) => ({ rows: s.rows.filter((r) => r.key !== key) }))
        forget(key)
        save()
      },
      clearDone: () => set((s) => ({ rows: s.rows.filter((r) => r.status !== 'done') })),
      stopAll: () => {
        stops.forEach((stop) => stop.abort())
        ;[...files.keys()].forEach(forget)
        set({ rows: [], offline: false })
        save()
      },

      restore: (saved) => {
        const known = new Set(get().rows.map((r) => r.key))
        const back = saved.filter(({ row }) => !known.has(row.key))
        back.forEach(({ row, file }) => files.set(row.key, file))
        set((s) => ({ rows: [...s.rows, ...back.map(({ row }): UploadRow => ({ ...row, thumb: null, ...(!['duplicate', 'failed'].includes(row.status) && { status: 'waiting', progress: 0 }) }))] }))
        run()
      },
      onAdded: (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    }
  })
  return store
}

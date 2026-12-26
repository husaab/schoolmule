// src/store/useMediaJobsStore.ts
// Downloads, and moves that take more than a moment, on their way: shown in
// the same panel as uploads (components/media-library/UploadTray), so they go
// on while the person visits other pages.

import { create } from 'zustand'
import { downloadZip } from '@/lib/media/download'
import type { MediaDownload } from '@/services/types/mediaLibrary'
import { newKey } from './useMediaUploadsStore'

export interface MediaJob {
  id: string
  title: string
  /** 0 to 1; null while there is no telling. */
  progress: number | null
  detail: string
  status: 'running' | 'done' | 'failed'
  cancel: (() => void) | null
}

interface JobsState {
  jobs: MediaJob[]
  put: (job: MediaJob) => void
  patch: (id: string, change: Partial<MediaJob>) => void
  remove: (id: string) => void
  /** Signing out. */
  stopAll: () => void
  /** The originals, in a zip. `list` says which files, once asked. */
  download: (title: string, list: () => Promise<MediaDownload[]>) => Promise<void>
  /** Shows `work` in the panel if it isn't over within a second. Its result and its error are the caller's. */
  watch: <T>(title: string, work: Promise<T>) => Promise<T>
}

const SLOW_MS = 1000
const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : 'That didn’t work. Try again.')

export const useMediaJobsStore = create<JobsState>((set, get) => ({
  jobs: [],
  put: (job) => set((s) => ({ jobs: [...s.jobs, job] })),
  patch: (id, change) => set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...change } : j)) })),
  remove: (id) => {
    get().jobs.find((j) => j.id === id)?.cancel?.()
    set((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) }))
  },
  stopAll: () => get().jobs.forEach((j) => get().remove(j.id)),

  download: async (title, list) => {
    const id = newKey()
    const stop = new AbortController()
    const { put, patch } = get()
    put({ id, title: `Downloading ${title}`, progress: null, detail: 'Getting ready', status: 'running', cancel: () => stop.abort() })
    try {
      const files = await list()
      const { saved, missing } = await downloadZip(files, (done) => {
        patch(id, { progress: done / files.length, detail: done < files.length ? `${done} of ${files.length} files` : 'Putting the zip together' })
      }, stop.signal)
      patch(id, {
        title: `${title} downloaded`, status: missing.length ? 'failed' : 'done', progress: 1, cancel: null,
        detail: missing.length ? `${saved} saved. Not saved: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}` : `${saved} ${saved === 1 ? 'file' : 'files'}, in their original quality`,
      })
    } catch (err) {
      if (!stop.signal.aborted) patch(id, { title: `${title} couldn’t be downloaded`, status: 'failed', detail: messageOf(err), cancel: null })
    }
  },

  watch: async (title, work) => {
    const id = newKey()
    const timer = setTimeout(() => get().put({ id, title, progress: null, detail: 'You can go on working', status: 'running', cancel: null }), SLOW_MS)
    try {
      return await work
    } finally {
      clearTimeout(timer)
      get().remove(id)
    }
  },
}))

// src/lib/media/words.ts
// What the Media Library says: how many of what, what an action did, how an
// upload is going. The same on the web and in the app. Pure.

import type { MediaAction, MediaDone, MediaUndone } from '@/services/types/mediaLibrary'

const number = (n: number) => n.toLocaleString('en-CA')

/** "12 photos", "3 folders", "2 folders and 1 file". */
export function countOf({ files, folders }: { files: number; folders: number }, photos = false): string {
  const parts: string[] = []
  if (folders > 0) parts.push(`${number(folders)} ${folders === 1 ? 'folder' : 'folders'}`)
  if (files > 0 || folders === 0) parts.push(`${number(files)} ${photos ? (files === 1 ? 'photo' : 'photos') : files === 1 ? 'file' : 'files'}`)
  return parts.join(' and ')
}

/** What was left and why, or null: "3 were left because someone else added them." */
export function leftLine(done: Pick<MediaDone, 'left' | 'why' | 'gone'>): string | null {
  const left = done.left.files + done.left.folders
  const lines: string[] = []
  if (left > 0) lines.push(`${number(left)} ${left === 1 ? 'was' : 'were'} left: ${left === 1 ? (done.why ?? '').replace(/\bthem$/, 'it') : done.why}.`)
  if (done.gone > 0) lines.push(`${number(done.gone)} had already been moved or deleted by someone else.`)
  return lines.join(' ') || null
}

/** "12 photos moved to Eid 2026". */
export function doneLine(action: MediaAction, done: MediaDone, { photos = false, to = '' }: { photos?: boolean; to?: string } = {}): string {
  const what = countOf(done, photos)
  switch (action) {
    case 'move': return `${what} moved to ${to}`
    case 'pin': return `${what} pinned`
    case 'unpin': return `${what} unpinned`
    case 'trash': return `${what} moved to Trash`
    case 'restore': return `${what} restored`
    default: return `${countOf({ files: done.files + (done.inside ?? 0), folders: done.folders }, photos)} erased for good`
  }
}

export const undoneLine = (undone: MediaUndone): string =>
  (undone.left === 0 ? 'Undone' : `Undone, except ${number(undone.left)} that ${undone.left === 1 ? 'has' : 'have'} changed since`)

export interface Progress { total: number; done: number; failed: number; active: number; asking: number }

/** The upload panel's heading. */
export function uploadTitle({ done, failed, active, asking }: Progress): string {
  if (active > 0) return `Uploading ${number(Math.min(done + failed + 1, done + failed + active))} of ${number(done + failed + active)}`
  if (asking > 0) return `${number(asking)} ${asking === 1 ? 'file is' : 'files are'} already there`
  if (failed === 0) return `${number(done)} ${done === 1 ? 'upload' : 'uploads'} complete`
  return done === 0 ? `${number(failed)} ${failed === 1 ? 'upload' : 'uploads'} failed` : `${number(done)} complete, ${number(failed)} failed`
}

/** A moment in an upload: when, and how many bytes had gone by then. */
export interface Sample { at: number; sent: number }
const WINDOW = 20_000

/** Keeps the last 20 seconds. Starts over when the amount goes back (files were taken off, a new batch). */
export function addSample(samples: Sample[], now: Sample): Sample[] {
  const last = samples[samples.length - 1]
  if (last && now.sent < last.sent) return [now]
  return [...samples.filter((s) => now.at - s.at <= WINDOW), now]
}

/** Seconds to go at the recent speed, or null while it is too early to say. */
export function secondsLeft(samples: Sample[], remaining: number): number | null {
  const [first, last] = [samples[0], samples[samples.length - 1]]
  if (!first || last.at - first.at < 3000 || last.sent <= first.sent) return null
  return (remaining * (last.at - first.at)) / (last.sent - first.sent) / 1000
}

export function timeLeft(seconds: number | null): string {
  if (seconds === null) return ''
  if (seconds < 50) return 'Less than a minute left'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `About ${Math.max(1, minutes)} ${minutes <= 1 ? 'minute' : 'minutes'} left`
  const hours = Math.round(minutes / 60)
  return `About ${hours} ${hours === 1 ? 'hour' : 'hours'} left`
}

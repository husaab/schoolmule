// src/lib/media/words.ts
// What the Media Library says: how many of what, what an action did, how an
// upload is going. The same on the web and in the app. Pure.

import type { MediaAction, MediaAudienceChange, MediaDone, MediaItem, MediaLevel, MediaShared, MediaUndone } from '@/services/types/mediaLibrary'
import { familyLines } from './albums'
import { formatSize, type UploadCheck } from './library'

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
  if (left > 0) lines.push(`${number(left)} ${left === 1 ? 'was' : 'were'} left: ${left === 1 ? (done.why ?? '').replace(/\bthem\b/g, 'it').replace('they stay', 'it stays').replace('they were', 'it was') : done.why}.`)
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

// ─── Videos ───

/** "0:07", "12:30", "1:02:03". */
export function videoLength(ms: number): string {
  const all = Math.max(0, Math.round(ms / 1000))
  const [h, m, s] = [Math.floor(all / 3600), Math.floor((all % 3600) / 60), all % 60]
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`
}
/** What stands on a video that can't be played: null once it can. */
export const videoLine = (item: Pick<MediaItem, 'video'>): string | null =>
  (!item.video || item.video.state === 'ready' ? null : item.video.state === 'failed' ? 'Couldn’t be made ready to play' : 'Getting this video ready')

/** The question before a large upload, or word that it doesn't fit. */
export function uploadQuestion({ files, videos, bytes, left, fits }: UploadCheck): { title: string; text: string } {
  const what = videos === files ? `${number(files)} ${files === 1 ? 'video' : 'videos'}` : `${number(files)} ${files === 1 ? 'file' : 'files'}`
  return fits
    ? { title: `Upload ${formatSize(bytes)}?`, text: `${what}, ${formatSize(bytes)} in all. The library has ${formatSize(left)} left.` }
    : { title: 'Not enough room', text: `${what} ${files === 1 ? 'needs' : 'need'} ${formatSize(bytes)}, and the library has ${formatSize(left)} left. Nothing was uploaded. Choose fewer, or delete files and empty the trash.` }
}

// ─── Sharing ───

export const LEVELS: { value: MediaLevel; label: string; means: string }[] = [
  { value: 'view', label: 'Can view', means: 'See and download' },
  { value: 'add', label: 'Can add', means: 'Also upload, make folders, and change what they added' },
  { value: 'edit', label: 'Can edit', means: 'Also rename, move, pin and delete anything inside' },
]
export const levelLabel = (level: MediaLevel): string => LEVELS.find((l) => l.value === level)!.label
export const ADMINS_SEE = 'School admins can see everything in the library.'

const listed = (names: string[], more: number): string => {
  const all = more > 0 ? [...names, `${number(more)} more`] : names
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`
}
/** "Shared with Ms. Test, Mr. Sample and 2 more", or null when it isn't shared. */
export const sharedLine = (shared: MediaShared | null): string | null =>
  shared && (shared.everyone ? 'Shared with all staff' : `Shared with ${listed(shared.names, shared.more)}`)

/** "8 more people will be able to see these 12 photos.", before a move that lets people in or shuts them out. */
export function audienceLines(change: MediaAudienceChange, photos = false): string[] {
  const { files, folders } = change
  const people = (n: number) => `${number(n)} ${n === 1 ? 'person' : 'people'}`
  const one = files + folders === 1 || (folders === 1 && files === 0)
  const what = one ? `this ${folders ? 'folder' : photos ? 'photo' : 'file'}`
    : folders === 0 ? `these ${countOf(change, photos)}`
    : `${folders === 1 ? 'this folder' : `these ${number(folders)} folders`}${files ? ` and ${countOf({ files, folders: 0 })}` : ''}`
  const lines: string[] = []
  if (change.more > 0) lines.push(`${number(change.more)} more ${change.more === 1 ? 'person' : 'people'} will be able to see ${what}.`)
  if (change.fewer > 0) lines.push(`${people(change.fewer)} will no longer be able to see ${change.more > 0 ? (one ? 'it' : 'them') : what}.`)
  return [...lines, ...familyLines(change)]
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

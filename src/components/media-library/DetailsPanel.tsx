// The right-hand side: what is selected. One file with its picture and dates,
// one folder with what it holds, or how much several come to.
'use client'

import { useEffect, useState } from 'react'
import { PencilSquareIcon, UserPlusIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { FolderIcon } from '@heroicons/react/24/solid'
import { Button } from '@/components/shared/modalKit'
import { ADMINS_SEE, countOf, sharedLine, videoLength } from '@/lib/media/words'
import { itemFamilies } from '@/lib/media/albums'
import { formatSize } from '@/lib/media/library'
import { countMediaFolders } from '@/services/mediaLibraryService'
import type { AlbumState, MediaFamilies, MediaItem, MediaShared, MediaSummary } from '@/services/types/mediaLibrary'
import { Picture } from './MediaTile'

/** What some folders hold, asked a moment after they were selected. */
export function useFolderSummary(folderIds: string[]): MediaSummary | null {
  const key = folderIds.join(',')
  const [answer, setAnswer] = useState<{ key: string; summary: MediaSummary } | null>(null)
  useEffect(() => {
    if (!key || key.length > 6000) return
    const timer = setTimeout(() => { countMediaFolders(key.split(',')).then((summary) => setAnswer({ key, summary }), () => {}) }, 250)
    return () => clearTimeout(timer)
  }, [key])
  return answer?.key === key ? answer.summary : null
}

export type Subject =
  | { kind: 'none'; name: string }
  | { kind: 'file'; item: MediaItem; where: string }
  | { kind: 'folder'; name: string; by: string; where: string; summary: MediaSummary | null; shared: MediaShared | null; sharedBy: string | null; sharedAt: string | null; families?: MediaFamilies | null }
  | { kind: 'many'; files: number; folders: number; bytes: number | null; photos: MediaItem[] }

const when = (iso: string) => new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })
const taken = (item: MediaItem) => {
  if (!item.takenAt) return 'Not known'
  const midnight = item.takenAt.endsWith('T00:00:00')
  return new Date(`${item.takenAt.slice(0, 19)}Z`).toLocaleString('en-CA', { timeZone: 'UTC', dateStyle: 'medium', ...(!midnight && { timeStyle: 'short' }) })
}

/** Who can see it, and who shared it with this person. */
export const sharingFacts = (thing: { shared: MediaShared | null; sharedBy: string | null; sharedAt: string | null; families?: MediaFamilies | AlbumState | null }): [string, string][] => [
  ['Who can see it', thing.shared ? `${sharedLine(thing.shared)}. ${ADMINS_SEE}` : 'Only the person who added it and school admins'],
  ...(thing.families ? [['Families', typeof thing.families === 'string' ? itemFamilies(thing.families)! : `Families can see this: ${thing.families.who}, as “${thing.families.title}”`] as [string, string]] : []),
  ...(thing.sharedAt ? [['Shared with you', `${when(thing.sharedAt)}${thing.sharedBy ? `, by ${thing.sharedBy}` : ''}`] as [string, string]] : []),
]

export default function DetailsPanel({ subject, onEdit, onShare, onClose }: { subject: Subject; onEdit: ((item: MediaItem) => void) | null; onShare: (() => void) | null; onClose: () => void }) {
  const facts: [string, string][] = subject.kind === 'file' ? [
    ['Date taken', taken(subject.item)],
    ['Added', when(subject.item.addedAt)],
    ['Added by', subject.item.addedBy.name],
    ['Size', formatSize(subject.item.sizeBytes)],
    ...(subject.item.width && subject.item.height ? [['Dimensions', `${subject.item.width} × ${subject.item.height}`] as [string, string]] : []),
    ...(subject.item.video?.durationMs ? [['Length', videoLength(subject.item.video.durationMs)] as [string, string]] : []),
    ['Folder', subject.where],
    ...sharingFacts(subject.item),
  ] : subject.kind === 'folder' ? [
    ['Holds', subject.summary ? (subject.summary.allFiles === 0 ? 'No files' : `${countOf({ files: subject.summary.allFiles, folders: 0 })}, ${formatSize(subject.summary.bytes)}`) : 'Counting…'],
    ['Made by', subject.by],
    ['In', subject.where],
    ...sharingFacts(subject),
  ] : subject.kind === 'many' ? [
    ['Selected', countOf(subject)],
    ['Total size', subject.bytes === null ? 'Counting…' : formatSize(subject.bytes)],
  ] : []
  const title = subject.kind === 'file' ? subject.item.name : subject.kind === 'many' ? `${(subject.files + subject.folders).toLocaleString('en-CA')} selected` : subject.name

  return (
    <aside aria-label="Details" className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 break-words text-sm font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close details" title="Close" className="-mr-1.5 -mt-1.5 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"><XMarkIcon className="h-5 w-5" /></button>
      </div>
      {subject.kind === 'none' && <p className="mt-3 text-sm text-slate-500">Select a file or a folder to see its details here.</p>}
      {subject.kind === 'file' && <div className="mt-3 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-slate-100 [&_img]:object-contain"><Picture key={subject.item.itemId} item={subject.item} /></div>}
      {subject.kind === 'folder' && <div className="mt-3 flex aspect-[4/3] items-center justify-center rounded-xl bg-slate-100"><FolderIcon className="h-16 w-16 text-cyan-700" aria-hidden="true" /></div>}
      {subject.kind === 'many' && subject.photos.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-1">{subject.photos.slice(0, 6).map((i) => <span key={i.itemId} className="block aspect-square overflow-hidden rounded-md bg-slate-100"><Picture item={i} small /></span>)}</div>
      )}
      {subject.kind === 'file' && subject.item.caption && <p className="mt-3 whitespace-pre-line break-words text-sm text-slate-700">{subject.item.caption}</p>}
      {facts.length > 0 && (
        <dl className="mt-3 space-y-2.5">
          {facts.map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="break-words text-sm text-slate-800">{value}</dd></div>)}
        </dl>
      )}
      {onShare && <Button type="button" variant="secondary" className="mt-4 w-full" onClick={onShare}><UserPlusIcon className="h-4 w-4" />Share</Button>}
      {subject.kind === 'file' && onEdit && <Button type="button" variant="secondary" className="mt-2 w-full" onClick={() => onEdit(subject.item)}><PencilSquareIcon className="h-4 w-4" />Edit details</Button>}
    </aside>
  )
}

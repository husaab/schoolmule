// One file or folder in the library, as a tile or as a line of the list. It
// only draws: presses are read from `data-key` and `data-act` by the page
// (MediaLibrary), so thousands of them share one set of handlers.
'use client'

import { memo, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { EllipsisVerticalIcon } from '@heroicons/react/24/outline'
import { BookmarkIcon, CheckIcon, DocumentIcon, DocumentTextIcon, EyeSlashIcon, FilmIcon, FolderIcon, HeartIcon, PhotoIcon, PlayIcon, UserGroupIcon } from '@heroicons/react/24/solid'
import { familyBadge, itemFamilies, reviewLine } from '@/lib/media/albums'
import { dateLine, formatSize, stemOf } from '@/lib/media/library'
import { sharedLine, videoLength, videoLine } from '@/lib/media/words'
import type { MediaFamilies, MediaItem, MediaShared } from '@/services/types/mediaLibrary'

/** A folder as the page shows it: an open one, a search's, or the trash's. */
export interface FolderCard { folderId: string; name: string; by: string; detail: string | null; shared: MediaShared | null; families?: MediaFamilies | null; sharedBy: string | null; drop: boolean }

interface Shared {
  dataKey: string
  index: number
  view: 'grid' | 'list'
  selected: boolean
  selecting: boolean
  /** Cut, waiting to be pasted. */
  faded: boolean
  /** The one the arrow keys are on. */
  current: boolean
  renaming: boolean
  onRename: (name: string | null) => void
  columns: Column[]
}
export type Column = 'taken' | 'added' | 'size' | 'person' | 'sharedBy' | 'deleted'
export const COLUMN_WIDTH: Record<Column, string> = { taken: '9rem', added: '9rem', size: '5.5rem', person: '9rem', sharedBy: '9rem', deleted: '9rem' }
export const listColumns = (columns: Column[]) => `2.75rem 2.25rem minmax(0,1fr) ${columns.map((c) => COLUMN_WIDTH[c]).join(' ')} 2.75rem`

const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' })

const RING = 'outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2'
const DROP = 'data-[over=true]:border-cyan-500 data-[over=true]:bg-cyan-50 data-[over=true]:ring-2 data-[over=true]:ring-cyan-500'

/** The name, or a box to change it. `caption`: shown instead of the name, and a click on it doesn't rename. */
function Name({ name, caption, keepEnding, renaming, onRename, className }: { name: string; caption?: string | null; keepEnding: boolean; renaming: boolean; onRename: Shared['onRename']; className: string }) {
  if (!renaming) return <span className={className} title={caption || name} data-name={caption ? undefined : ''}>{caption || name}</span>
  return <RenameBox name={name} keepEnding={keepEnding} onRename={onRename} />
}
/** How wide the box gets for a name its own place is too narrow for, and about what a letter and the padding take. */
const BOX_WIDTH = 288
const LETTER = 8
const PADDING = 24
/** Opens over what is around it when the whole name needs the room. A file's ending is shown and stays as it is. */
export function RenameBox({ name, keepEnding, onRename }: { name: string; keepEnding: boolean; onRename: Shared['onRename'] }) {
  const stem = keepEnding ? stemOf(name) : name
  const [value, setValue] = useState(stem)
  const over = useRef(false)
  const spot = useRef<HTMLSpanElement>(null)
  const box = useRef<HTMLSpanElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const letters = value.length + name.length - stem.length
  useLayoutEffect(() => {
    const place = () => {
      const at = spot.current!.getBoundingClientRect()
      const page = spot.current!.closest('[data-surface]')?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth }
      const width = Math.min(letters * LETTER + PADDING > at.width ? Math.max(at.width, BOX_WIDTH) : at.width, page.right - page.left)
      box.current!.style.width = `${width}px`
      box.current!.style.left = `${Math.max(page.left, Math.min(at.left, page.right - width)) - at.left}px`
      const el = field.current!
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [value, letters])
  // Not on its own: that would run before the box has its size.
  useLayoutEffect(() => { field.current!.focus(); field.current!.select() }, [])

  const done = (save: boolean) => {
    if (over.current) return
    over.current = true
    onRename(save && value.trim() && value.trim() !== stem ? value.trim() : null)
  }
  const key = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') { e.preventDefault(); done(true) }
    if (e.key === 'Escape') { e.preventDefault(); done(false) }
  }
  return (
    <span ref={spot} className="relative block h-8 w-full min-w-0">
      <span
        ref={box} data-still onMouseDown={(e) => { if (e.target !== field.current) e.preventDefault() }}
        className="absolute top-0 flex items-end rounded-md border border-cyan-500 bg-white text-sm text-slate-900 shadow-lg ring-2 ring-cyan-200"
      >
        <textarea
          ref={field} rows={1} value={value} maxLength={keepEnding ? 200 : 120} aria-label={`New name for ${name}`}
          onChange={(e) => setValue(e.target.value.replace(/[\r\n]+/g, ' '))} onKeyDown={key} onBlur={() => done(true)}
          className="block min-w-0 flex-1 cursor-text select-text resize-none overflow-hidden bg-transparent px-2 py-1.5 leading-5 outline-none [overflow-wrap:anywhere]"
        />
        {name.length > stem.length && <span className="shrink-0 py-1.5 pr-2 leading-5 text-slate-500">{name.slice(stem.length)}</span>}
      </span>
    </span>
  )
}

function Tick({ name, selected, always, current, className }: { name: string; selected: boolean; always: boolean; current: boolean; className: string }) {
  return (
    <button
      type="button" role="checkbox" aria-checked={selected} aria-label={`Select ${name}`} data-act="tick" tabIndex={current ? 0 : -1}
      className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg focus:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-cyan-500 ${
        always ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'} ${className}`}
    >
      <span className={`flex h-5 w-5 items-center justify-center rounded-md border-2 ${selected ? 'border-cyan-600 bg-cyan-600 text-white' : 'border-slate-500 bg-white/90 text-transparent'}`}>
        <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </button>
  )
}

const More = ({ name, current, className = '' }: { name: string; current: boolean; className?: string }) => (
  <button
    type="button" aria-haspopup="menu" aria-label={`Options for ${name}`} title="Options" data-act="menu" tabIndex={current ? 0 : -1}
    className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${className}`}
  >
    <EllipsisVerticalIcon className="h-5 w-5" aria-hidden="true" />
  </button>
)

/** That other people can see it; who, on hover. */
const SharedMark = ({ shared }: { shared: MediaShared | null }) => (shared
  ? <span title={sharedLine(shared)!} className="shrink-0 text-slate-400"><UserGroupIcon className="h-4 w-4" aria-hidden="true" /></span>
  : null)
/** On a file that families don't see although its folder is shared with them. */
const FamilyMark = ({ item }: { item: MediaItem }) => (item.families === 'waiting' || item.families === 'hidden'
  ? (
    <span title={itemFamilies(item.families)!} className="pointer-events-none flex max-w-full items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-xs font-medium text-slate-700 shadow-sm">
      {item.families === 'hidden' ? <><EyeSlashIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="truncate">Hidden</span></> : <><HeartIcon className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" /><span className="truncate">Review</span></>}
    </span>
  ) : null)
const familyLine = (f: MediaFamilies) => `Families can see this: ${f.who}${f.waiting ? `. ${reviewLine(f.waiting)}` : ''}`
/** On a folder shared with families. */
const FamilyBadge = ({ families }: { families: MediaFamilies | null | undefined }) => (families
  ? (
    <span title={familyLine(families)} className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-950">
      <HeartIcon className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="truncate">{familyBadge(families)}</span>
    </span>
  ) : null)
const spoken = (thing: { shared: MediaShared | null }) => (thing.shared ? `. ${sharedLine(thing.shared)}` : '')

export function FileIcon({ kind, className }: { kind: MediaItem['kind']; className: string }) {
  const Icon = kind === 'photo' ? PhotoIcon : kind === 'video' ? FilmIcon : kind === 'pdf' ? DocumentTextIcon : DocumentIcon
  return <Icon className={className} aria-hidden="true" />
}

export function Picture({ item, small = false }: { item: MediaItem; small?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null)
  const thumb = item.thumbUrl && item.thumbUrl !== broken ? item.thumbUrl : null
  if (thumb) {
    // eslint-disable-next-line @next/next/no-img-element -- a signed storage link, already the right size
    return <img src={thumb} alt="" decoding="async" draggable={false} onError={() => setBroken(thumb)} className="h-full w-full object-cover" />
  }
  if (small) return <FileIcon kind={item.kind} className="h-5 w-5 text-slate-400" />
  return (
    <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
      <FileIcon kind={item.kind} className="h-10 w-10" />
      <span className="text-xs font-medium uppercase text-slate-500">{item.name.split('.').pop()}</span>
      {item.kind === 'photo' && <span className="text-xs text-slate-500">No preview</span>}
      {videoLine(item) && <span className="px-3 text-center text-xs text-slate-600">{videoLine(item)}</span>}
    </span>
  )
}

type CellProps = Shared & { className: string; label: string; drop?: string; children: ReactNode }
const Cell = ({ dataKey, index, selected, current, faded, renaming, className, label, drop, children }: CellProps) => (
  <div
    role="gridcell" aria-selected={selected} aria-label={label} tabIndex={current ? 0 : -1} data-key={dataKey} data-index={index} data-drop={drop}
    className={`group relative cursor-default ${RING} ${faded ? 'opacity-45' : ''} ${renaming ? 'z-20' : ''} ${className}`}
  >
    {children}
  </div>
)

export const FileCell = memo(function FileCell({ item, mark, ...p }: Shared & { item: MediaItem; mark: boolean }) {
  const label = `${item.name}. ${item.caption ? `${item.caption}. ` : ''}${dateLine(item)}, by ${item.addedBy.name}${item.kind === 'video' ? `. Video${item.video?.durationMs ? `, ${videoLength(item.video.durationMs)}` : ''}${videoLine(item) ? `. ${videoLine(item)}` : ''}` : ''}${item.pinned ? '. Pinned' : ''}${spoken(item)}${item.families ? `. ${itemFamilies(item.families)}` : ''}`
  if (p.view === 'list') {
    const cell: Record<Column, string> = {
      taken: item.takenAt ? shortDay(item.takenDay) : '', added: shortDay(item.addedDay), size: formatSize(item.sizeBytes), person: item.addedBy.name, sharedBy: item.sharedBy ?? '',
      deleted: item.deletedAt ? new Date(item.deletedAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : '',
    }
    return (
      <Cell {...p} label={label} className={`grid h-full items-center gap-2 border-b border-slate-100 px-1 text-sm ${p.selected ? 'bg-cyan-50' : 'bg-white hover:bg-slate-50'}`}>
        <ListLine {...p} name={item.name} icon={<Picture item={item} small />} pinned={item.pinned} badge={<FamilyMark item={item} />} shared={mark ? item.shared : null} keepEnding cells={p.columns.map((c) => cell[c])} />
      </Cell>
    )
  }
  return (
    <Cell {...p} label={label} className={`flex h-full flex-col rounded-xl ${p.selected ? 'bg-cyan-50 ring-2 ring-cyan-600' : ''}`}>
      <span className={`block min-h-0 flex-1 overflow-hidden bg-slate-200/70 transition-[margin,border-radius] duration-100 ${p.selected ? 'mx-2 mt-2 rounded-lg' : 'rounded-xl'}`}><Picture item={item} /></span>
      <Tick name={item.name} selected={p.selected} always={p.selecting} current={p.current} className="absolute left-0.5 top-0.5" />
      {item.pinned && (
        <span title="Pinned" className="pointer-events-none absolute right-2 top-2 rounded-full bg-white/95 p-1 text-amber-700 shadow-sm"><BookmarkIcon className="h-3.5 w-3.5" aria-hidden="true" /></span>
      )}
      {item.video?.state === 'ready' && (
        <span className="pointer-events-none absolute bottom-11 right-2 flex items-center gap-1 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">
          <PlayIcon className="h-3 w-3" aria-hidden="true" />{item.video.durationMs !== null && videoLength(item.video.durationMs)}
        </span>
      )}
      {!item.sharedBy && item.families && item.families !== 'shown' && <span className="absolute bottom-11 left-1.5 flex max-w-[70%]"><FamilyMark item={item} /></span>}
      {item.sharedBy && (
        <span className={`pointer-events-none absolute bottom-11 left-2 flex ${item.kind === 'video' ? 'right-20' : 'right-2'}`}><span className="truncate rounded-full bg-white/95 px-2 py-0.5 text-xs text-slate-700 shadow-sm">By {item.sharedBy}</span></span>
      )}
      <span className="flex h-9 shrink-0 items-center gap-1 pl-1.5">
        <Name name={item.name} caption={item.caption} keepEnding renaming={p.renaming} onRename={p.onRename} className="min-w-0 flex-1 truncate text-xs text-slate-700" />
        {!p.renaming && mark && <SharedMark shared={item.shared} />}
        {!p.renaming && <More name={item.name} current={p.current} />}
      </span>
    </Cell>
  )
})

export const FolderCell = memo(function FolderCell({ folder, drop, ...p }: Shared & { folder: FolderCard; drop: boolean }) {
  const label = `Folder ${folder.name}${folder.detail ? `, ${folder.detail}` : ''}${spoken(folder)}${folder.families ? `. ${familyLine(folder.families)}` : ''}`
  const target = drop && folder.drop ? folder.folderId : undefined
  if (p.view === 'list') {
    return (
      <Cell {...p} label={label} drop={target} className={`grid h-full items-center gap-2 border-b border-slate-100 px-1 text-sm ${p.selected ? 'bg-cyan-50' : 'bg-white hover:bg-slate-50'} ${DROP}`}>
        <ListLine {...p} name={folder.name} icon={<FolderIcon className="h-5 w-5 text-cyan-700" aria-hidden="true" />} pinned={false} badge={<FamilyBadge families={folder.families} />} shared={folder.shared} keepEnding={false} cells={p.columns.map((c) => (c === 'person' ? folder.by : c === 'sharedBy' ? folder.sharedBy ?? '' : c === 'deleted' ? folder.detail ?? '' : ''))} />
      </Cell>
    )
  }
  return (
    <Cell {...p} label={label} drop={target} className={`flex h-full items-center rounded-xl border ${p.selected ? 'border-cyan-600 bg-cyan-50 ring-1 ring-cyan-600' : 'border-slate-200 bg-white hover:border-cyan-300'} ${DROP}`}>
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        <FolderIcon className={`h-6 w-6 text-cyan-700 ${p.selecting ? 'opacity-0' : 'group-hover:opacity-0 group-focus-visible:opacity-0'}`} aria-hidden="true" />
        <Tick name={folder.name} selected={p.selected} always={p.selecting} current={p.current} className="absolute inset-0" />
      </span>
      <span className="min-w-0 flex-1">
        <Name name={folder.name} keepEnding={false} renaming={p.renaming} onRename={p.onRename} className="block truncate text-sm font-medium text-slate-800" />
        {folder.detail && !p.renaming && <span className="block truncate text-xs text-slate-500">{folder.detail}</span>}
        {folder.families && !folder.detail && !p.renaming && <span className="flex"><FamilyBadge families={folder.families} /></span>}
      </span>
      {!p.renaming && <SharedMark shared={folder.shared} />}
      {!p.renaming && <More name={folder.name} current={p.current} className="mr-1" />}
    </Cell>
  )
})

function ListLine({ name, icon, pinned, badge, shared, keepEnding, cells, selected, selecting, current, renaming, onRename }: Shared & { name: string; icon: ReactNode; pinned: boolean; badge: ReactNode; shared: MediaShared | null; keepEnding: boolean; cells: string[] }) {
  return (
    <>
      <Tick name={name} selected={selected} always={selecting} current={current} className="" />
      <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-md bg-slate-100">{icon}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <Name name={name} keepEnding={keepEnding} renaming={renaming} onRename={onRename} className="truncate font-medium text-slate-800" />
        {pinned && <BookmarkIcon className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-label="Pinned" />}
        <SharedMark shared={shared} />
        {badge}
      </span>
      {cells.map((text, i) => <span key={i} className="truncate text-xs text-slate-600">{text}</span>)}
      <More name={name} current={current} />
    </>
  )
}

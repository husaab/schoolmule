// The left-hand side: their files (all files for someone who manages the
// library), Shared with me, Recent, Pinned and Trash, with the folders under the
// first two. Folders open while something is held over them; those they may add
// to, and Trash, take a drop.
'use client'

import { type KeyboardEvent } from 'react'
import { BookmarkIcon, ChevronRightIcon, ClockIcon, FolderIcon, FolderOpenIcon, RectangleStackIcon, TrashIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { homeName, SHARED_NAME, sharedFolders, TOP, topFolders } from '@/lib/media/library'
import { sharedLine } from '@/lib/media/words'
import type { MediaFolder, MediaLibraryStatus, MediaQuery } from '@/services/types/mediaLibrary'

interface Props {
  folders: MediaFolder[]
  query: MediaQuery
  status: MediaLibraryStatus
  open: ReadonlySet<string>
  onToggle: (folderId: string) => void
  onGo: (to: { folder: string | null } | { view: 'recent' | 'pinned' | 'shared' | 'trash' }) => void
}
export const PLACES = [
  { view: 'recent' as const, label: 'Recent', icon: ClockIcon },
  { view: 'pinned' as const, label: 'Pinned', icon: BookmarkIcon },
  { view: 'trash' as const, label: 'Trash', icon: TrashIcon },
]
const ROW = 'flex min-h-9 w-full min-w-0 items-center gap-2 rounded-lg pr-2 text-left text-sm cursor-pointer border border-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 data-[over=true]:border-cyan-500 data-[over=true]:bg-cyan-50 data-[over=true]:ring-1 data-[over=true]:ring-cyan-500'
const look = (here: boolean) => (here ? 'bg-cyan-100/70 font-semibold text-cyan-900' : 'text-slate-700 hover:bg-slate-200/60')

export default function FolderTree({ folders, query, status, open, onToggle, onGo }: Props) {
  const children = new Map<string | null, MediaFolder[]>()
  for (const f of folders) children.set(f.parentId, [...(children.get(f.parentId) ?? []), f])
  const here = query.view || query.q ? undefined : query.folder

  // Arrows go up and down the visible rows, and open and close a folder.
  const key = (e: KeyboardEvent<HTMLElement>) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-row]')
    if (!row || e.ctrlKey || e.metaKey || e.altKey) return
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-row]')]
    const at = all.indexOf(row)
    const id = row.dataset.row!
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key]
    if (to !== undefined) all[Math.max(0, Math.min(all.length - 1, to))]?.focus()
    else if (e.key === 'ArrowRight' && row.getAttribute('aria-expanded') === 'false') onToggle(id)
    else if (e.key === 'ArrowLeft' && row.getAttribute('aria-expanded') === 'true') onToggle(id)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const branch = (some: MediaFolder[], depth: number): React.ReactNode => some.map((f) => {
    const inside = (children.get(f.folderId)?.length ?? 0) > 0
    const isOpen = open.has(f.folderId)
    const Icon = isOpen && inside ? FolderOpenIcon : FolderIcon
    return (
      <li key={f.folderId} role="none">
        <div className="flex items-center" style={{ paddingLeft: Math.min(depth, 8) * 14 }}>
          {inside
            ? <button type="button" tabIndex={-1} onClick={() => onToggle(f.folderId)} aria-label={`${isOpen ? 'Close' : 'Open'} ${f.name}`} className="flex h-8 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-slate-500 hover:text-slate-800"><ChevronRightIcon className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-90' : ''}`} aria-hidden="true" /></button>
            : <span className="w-6 shrink-0" />}
          <button
            type="button" role="treeitem" aria-selected={here === f.folderId} aria-expanded={inside ? isOpen : undefined} aria-level={depth + 1} data-row={f.folderId}
            data-drop={f.canAdd ? f.folderId : undefined} data-closed={inside && !isOpen ? f.folderId : undefined} title={f.name}
            onClick={() => onGo({ folder: f.folderId })} className={`${ROW} pl-1 ${look(here === f.folderId)}`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1 truncate">{f.name}</span>
            {f.shared && <span title={sharedLine(f.shared)!} className="shrink-0"><UserGroupIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" /><span className="sr-only">{sharedLine(f.shared)}</span></span>}
          </button>
        </div>
        {inside && isOpen && <ul role="group">{branch(children.get(f.folderId) ?? [], depth + 1)}</ul>}
      </li>
    )
  })

  return (
    <ul role="tree" aria-label="Places" onKeyDown={key} className="space-y-0.5 p-1">
      {status.canOwn && <li role="none">
        <button type="button" role="treeitem" aria-selected={here === null} aria-level={1} data-row="" data-drop={TOP} onClick={() => onGo({ folder: null })} className={`${ROW} pl-2 ${look(here === null)}`}>
          <RectangleStackIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{homeName(status)}
        </button>
        <ul role="group">{branch(topFolders(folders, status), 0)}</ul>
      </li>}
      <li role="none">
        <button type="button" role="treeitem" aria-selected={query.view === 'shared'} aria-level={1} data-row="shared" onClick={() => onGo({ view: 'shared' })} className={`${ROW} pl-2 ${look(query.view === 'shared')}`}>
          <UserGroupIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{SHARED_NAME}
        </button>
        {/* One inside another shared folder is found there; a manager has them all above. */}
        {!status.canManage && <ul role="group">{branch(sharedFolders(folders).filter((f) => f.parentId === null), 0)}</ul>}
      </li>
      {PLACES.map(({ view, label, icon: Icon }) => (
        <li key={view} role="none">
          <button type="button" role="treeitem" aria-selected={query.view === view} aria-level={1} data-row={view} onClick={() => onGo({ view })} className={`${ROW} pl-2 ${look(query.view === view)}`}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}
          </button>
        </li>
      ))}
    </ul>
  )
}

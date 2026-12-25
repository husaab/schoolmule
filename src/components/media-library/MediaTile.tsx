// One file in the library's grid: its thumbnail, a tick box and its name.
'use client'

import { memo, useState, type MouseEvent } from 'react'
import { BookmarkIcon, CheckIcon, DocumentIcon, DocumentTextIcon, PhotoIcon } from '@heroicons/react/24/solid'
import { dateLine } from '@/lib/media/library'
import type { MediaItem } from '@/services/types/mediaLibrary'

interface Props {
  item: MediaItem
  selected: boolean
  /** Something is ticked: a press ticks instead of opening. */
  selecting: boolean
  onOpen: (item: MediaItem) => void
  onSelect: (item: MediaItem, range: boolean) => void
}

function Placeholder({ item }: { item: MediaItem }) {
  const Icon = item.kind === 'photo' ? PhotoIcon : item.kind === 'pdf' ? DocumentTextIcon : DocumentIcon
  return (
    <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
      <Icon className="h-10 w-10" aria-hidden="true" />
      <span className="text-xs font-medium uppercase text-slate-500">{item.name.split('.').pop()}</span>
      {item.kind === 'photo' && <span className="text-xs text-slate-500">No preview</span>}
    </span>
  )
}

function MediaTile({ item, selected, selecting, onOpen, onSelect }: Props) {
  const [broken, setBroken] = useState<string | null>(null)
  const thumb = item.thumbUrl && item.thumbUrl !== broken ? item.thumbUrl : null
  const press = (e: MouseEvent) => (selecting || e.shiftKey ? onSelect(item, e.shiftKey) : onOpen(item))
  return (
    <li className="group relative min-w-0">
      <button
        type="button"
        onClick={press}
        aria-label={`${selecting ? (selected ? 'Unselect' : 'Select') : 'Open'} ${item.name}. ${item.caption ? `${item.caption}. ` : ''}${dateLine(item)}, by ${item.addedBy.name}${item.pinned ? '. Pinned' : ''}`}
        className={`block aspect-square w-full cursor-pointer overflow-hidden rounded-xl bg-slate-200/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 ${selected ? 'ring-2 ring-cyan-600 ring-offset-2' : ''}`}
      >
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- a signed storage link, already the right size
          <img src={thumb} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(thumb)} className="h-full w-full object-cover" />
        ) : <Placeholder item={item} />}
      </button>
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={`Select ${item.name}`}
        onClick={(e) => onSelect(item, e.shiftKey)}
        className={`absolute left-0 top-0 flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl focus:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
          selected || selecting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100'
        }`}
      >
        <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-sm ${selected ? 'border-cyan-600 bg-cyan-600 text-white' : 'border-white bg-slate-900/30 text-transparent'}`}>
          <CheckIcon className="h-4 w-4" aria-hidden="true" />
        </span>
      </button>
      {item.pinned && (
        <span title="Pinned" className="pointer-events-none absolute right-2 top-2 rounded-full bg-white/95 p-1 text-amber-700 shadow-sm">
          <BookmarkIcon className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      <p className="mt-1.5 truncate px-0.5 text-xs text-slate-600" title={item.name}>{item.caption || item.name}</p>
    </li>
  )
}

export default memo(MediaTile)

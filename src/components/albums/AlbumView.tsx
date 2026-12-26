// src/components/albums/AlbumView.tsx
// An album as families see it: its title, the school's words, and the photos
// and videos. The parent's Photos page and the preview staff check before
// sharing are this same component, so the preview can't differ from the album.
'use client'

import { useState, type ReactNode } from 'react'
import { FilmIcon, PhotoIcon, PlayIcon } from '@heroicons/react/24/solid'
import { albumCount } from '@/lib/media/albums'
import { videoLength } from '@/lib/media/words'

export interface AlbumThing {
  itemId: string
  kind: 'photo' | 'video'
  caption: string | null
  durationMs: number | null
  thumbUrl: string | null
}

export function AlbumHead({ title, message, photos, videos, day, action }: { title: string; message: string | null; photos: number; videos: number; day?: string; action?: ReactNode }) {
  return (
    <header className="mb-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-xl font-bold text-slate-900">{title}</h2>
        {action}
      </div>
      <p className="mt-0.5 text-sm text-slate-500">{[day, albumCount({ photos, videos })].filter(Boolean).join(' · ')}</p>
      {message && <p className="mt-3 max-w-2xl whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-700">{message}</p>}
    </header>
  )
}

const label = (item: AlbumThing, place: number) =>
  `${item.kind === 'video' ? 'Video' : 'Photo'} ${place}${item.kind === 'video' && item.durationMs ? `, ${videoLength(item.durationMs)}` : ''}${item.caption ? `. ${item.caption}` : ''}`

function Thumb({ item }: { item: AlbumThing }) {
  const [broken, setBroken] = useState<string | null>(null)
  if (item.thumbUrl && item.thumbUrl !== broken) {
    // eslint-disable-next-line @next/next/no-img-element -- a signed storage link, already the right size
    return <img src={item.thumbUrl} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(item.thumbUrl)} className="h-full w-full object-cover" />
  }
  const Icon = item.kind === 'video' ? FilmIcon : PhotoIcon
  return <span className="flex h-full w-full items-center justify-center text-slate-400"><Icon className="h-9 w-9" aria-hidden="true" /></span>
}

/** Square pictures; pressing one opens it. `under` puts something below each (what staff may do with it), `faded` dims one. */
export function AlbumGrid<T extends AlbumThing>({ items, onOpen, under, faded }: { items: T[]; onOpen: (itemId: string) => void; under?: (item: T) => ReactNode; faded?: (item: T) => boolean }) {
  return (
    <ul className={`grid gap-1.5 sm:gap-2 ${under ? 'grid-cols-2 gap-y-3 sm:grid-cols-3 md:grid-cols-4' : 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5'}`}>
      {items.map((item, i) => (
        <li key={item.itemId} className="min-w-0">
          <button
            type="button" onClick={() => onOpen(item.itemId)} aria-label={label(item, i + 1)}
            className={`relative block aspect-square w-full cursor-pointer overflow-hidden rounded-lg bg-slate-200/70 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 focus-visible:ring-offset-2 ${faded?.(item) ? 'opacity-35' : 'hover:opacity-90'}`}
          >
            <Thumb item={item} />
            {item.kind === 'video' && (
              <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">
                <PlayIcon className="h-3 w-3" aria-hidden="true" />{item.durationMs !== null && videoLength(item.durationMs)}
              </span>
            )}
          </button>
          {under?.(item)}
        </li>
      ))}
    </ul>
  )
}

// A parent's albums, newest first: cover, title, date and how many.
'use client'

import { PhotoIcon } from '@heroicons/react/24/outline'
import ParentEmptyState from '@/components/parent/ParentEmptyState'
import Spinner from '@/components/Spinner'
import { albumChildren, albumCount, albumDay, albumsFor } from '@/lib/media/albums'
import { parentAlbumsOwner, useParentAlbumsStore } from '@/store/useParentAlbumsStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useSelectedChild, useSelectedChildStore } from '@/store/useSelectedChildStore'
import { useUserStore } from '@/store/useUserStore'

export const QUIET = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white px-5 text-sm font-semibold text-amber-800 hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2'

export default function AlbumCards({ onOpen }: { onOpen: (albumId: string) => void }) {
  const user = useUserStore((s) => s.user)
  const yearId = useSchoolYearStore((s) => s.selectedYearId)
  const mine = useParentAlbumsStore((s) => s.owner === parentAlbumsOwner(user, yearId))
  const { albums, failed, load } = useParentAlbumsStore()
  const child = useSelectedChild()
  const children = useSelectedChildStore((s) => s.children)

  if (!mine || !albums) {
    return mine && failed
      ? <div className="rounded-2xl border border-stone-200/70 bg-white p-12 text-center"><p className="mb-4 text-sm text-slate-600">Your photos couldn’t be loaded.</p><button type="button" className={QUIET} onClick={() => void load(true)}>Try again</button></div>
      : <div className="flex justify-center py-20" role="status" aria-label="Loading photos"><Spinner size="lg" /></div>
  }
  const shown = albumsFor(albums, child?.studentId ?? null)
  if (shown.length === 0) {
    return <ParentEmptyState icon={PhotoIcon} title="No photos yet" message={child && albums.length > 0 ? `Nothing is shared for ${child.name.split(' ')[0]} now. Choose All children to see every album.` : 'When your school shares photos or videos with you, they show here.'} />
  }
  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((a) => {
        const who = child ? null : albumChildren(a, children)
        return (
          <li key={a.albumId}>
            <button type="button" onClick={() => onOpen(a.albumId)} className="group block w-full cursor-pointer overflow-hidden rounded-2xl border border-stone-200/70 bg-white text-left shadow-sm transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2">
              <span className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-stone-100 text-stone-400">
                {a.coverUrl
                  // eslint-disable-next-line @next/next/no-img-element -- a signed storage link, already the right size
                  ? <img src={a.coverUrl} alt="" className="h-full w-full object-cover" />
                  : <PhotoIcon className="h-10 w-10" aria-hidden="true" />}
              </span>
              <span className="block px-4 py-3">
                <span className="block break-words text-base font-semibold text-slate-900">{a.title}</span>
                <span className="mt-0.5 block text-sm text-stone-500">{albumDay(a.sharedAt)}</span>
                <span className="block text-sm text-stone-500">{albumCount(a)}{who ? ` · for ${who}` : ''}</span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

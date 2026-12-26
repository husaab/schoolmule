// One album, for a parent. Access is asked again for every page, picture and
// download, so an album that was stopped says so at the next press.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeftIcon, PhotoIcon } from '@heroicons/react/24/outline'
import { useMediaViewer } from '@/components/media/useMediaViewer'
import ParentEmptyState from '@/components/parent/ParentEmptyState'
import Spinner from '@/components/Spinner'
import { albumDay } from '@/lib/media/albums'
import { downloadUrl, type ViewerFile } from '@/lib/mediaViewer'
import { isApiError } from '@/services/apiClient'
import { getParentAlbumLink, openParentAlbum } from '@/services/parentAlbumsService'
import type { ParentAlbumItem, ParentAlbumPage } from '@/services/types/parentAlbums'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useParentAlbumsStore } from '@/store/useParentAlbumsStore'
import { QUIET } from './AlbumCards'
import { AlbumGrid, AlbumHead } from './AlbumView'

/** Picture links last an hour at most, and the album may have changed: read again when the parent comes back to it. */
const RENEW_MS = 60_000

export default function AlbumPage({ albumId, onBack }: { albumId: string; onBack: () => void }) {
  const [album, setAlbum] = useState<ParentAlbumPage | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'gone' | 'failed'>('loading')
  const [adding, setAdding] = useState(false)
  const notify = useNotificationStore((s) => s.showNotification)
  const reloadList = useParentAlbumsStore((s) => s.load)
  const { open, append, close, viewer } = useMediaViewer()
  const now = useRef(album)
  useEffect(() => { now.current = album })

  const failed = useCallback((err: unknown): boolean => {
    if (!isApiError(err) || err.code !== 'ALBUM_GONE') return false
    setState('gone')
    setAlbum(null)
    close()
    void reloadList(true)
    return true
  }, [close, reloadList])

  const read = useCallback(async () => {
    try {
      let page = await openParentAlbum(albumId)
      // As far as was already on screen.
      const have = now.current?.items.length ?? 0
      while (page.next && page.items.length < have) {
        const more = await openParentAlbum(albumId, page.next)
        page = { ...more, items: [...page.items, ...more.items] }
      }
      setAlbum(page)
      setState('ready')
    } catch (err) {
      if (!failed(err) && !now.current) setState('failed')
    }
  }, [albumId, failed])
  useEffect(() => {
    void read()
    let last = Date.now()
    const again = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < RENEW_MS) return
      last = Date.now()
      void read()
    }
    document.addEventListener('visibilitychange', again)
    const timer = setInterval(again, 5 * RENEW_MS)
    return () => { document.removeEventListener('visibilitychange', again); clearInterval(timer) }
  }, [read])

  const loading = useRef(false)
  const more = useCallback(async (): Promise<{ items: ParentAlbumItem[]; done: boolean } | null> => {
    const at = now.current
    if (!at?.next || loading.current) return null
    loading.current = true
    setAdding(true)
    try {
      const page = await openParentAlbum(albumId, at.next)
      setAlbum((a) => a && { ...page, items: [...a.items, ...page.items.filter((i) => !a.items.some((x) => x.itemId === i.itemId))] })
      return { items: page.items, done: !page.next }
    } catch (err) {
      if (!failed(err)) notify('More photos couldn’t be loaded. Try again.', 'error')
      return null
    } finally {
      loading.current = false
      setAdding(false)
    }
  }, [albumId, failed, notify])

  // The next ones come before the end of the page does.
  const end = useRef<HTMLDivElement>(null)
  const next = album?.next
  useEffect(() => {
    if (!next || !end.current) return
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) void more() }, { rootMargin: '800px' })
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [next, more])

  const link = async (itemId: string, of: 'view' | 'download') => {
    try {
      return await getParentAlbumLink(albumId, itemId, of)
    } catch (err) {
      failed(err)
      throw err
    }
  }
  const save = async (itemId: string) => {
    try {
      const { url, name } = await link(itemId, 'download')
      // Saved by the browser itself, so a long video doesn't have to fit in memory.
      const a = document.createElement('a')
      a.href = downloadUrl(url, name ?? 'photo')
      a.download = name ?? 'photo'
      a.rel = 'noopener'
      document.body.append(a)
      a.click()
      a.remove()
    } catch (err) {
      notify(err instanceof Error && err.message ? err.message : 'It couldn’t be saved. Try again.', 'error')
    }
  }
  const file = (title: string) => (item: ParentAlbumItem): ViewerFile => ({
    id: item.itemId, name: title, mimeType: 'image/jpeg', kind: item.kind === 'video' ? 'video' : undefined, poster: item.kind === 'video' ? item.thumbUrl : undefined,
    fileName: 'photo.jpg', caption: item.caption, resolve: () => link(item.itemId, 'view'), onDownload: () => void save(item.itemId),
  })
  const show = (itemId: string) => {
    const at = now.current
    if (!at) return
    open(at.items.map(file(at.title)), itemId, undefined, at.next ? () => void more().then((page) => { if (page) append(page.items.map(file(at.title)), page.done) }) : undefined)
  }

  return (
    <div>
      <button type="button" onClick={onBack} className="-ml-2 mb-3 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-amber-800 hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />All albums
      </button>
      {state === 'loading' && <div className="flex justify-center py-20" role="status" aria-label="Loading the album"><Spinner size="lg" /></div>}
      {state === 'gone' && <ParentEmptyState icon={PhotoIcon} title="This album isn’t available any more" message="Your school may have stopped sharing it, or it isn’t for your child’s class now." />}
      {state === 'failed' && <div className="rounded-2xl border border-stone-200/70 bg-white p-12 text-center"><p className="mb-4 text-sm text-slate-600">The album couldn’t be loaded.</p><button type="button" className={QUIET} onClick={() => { setState('loading'); void read() }}>Try again</button></div>}
      {album && state === 'ready' && (
        <>
          <AlbumHead title={album.title} message={album.message} photos={album.photos} videos={album.videos} day={albumDay(album.sharedAt)} />
          {album.items.length > 0
            ? <AlbumGrid items={album.items} onOpen={show} />
            : <ParentEmptyState icon={PhotoIcon} title="Nothing here right now" message="Your school may be adding photos to this album." />}
          <div ref={end} />
          {adding && <div className="flex justify-center py-6"><Spinner size="lg" /></div>}
        </>
      )}
      {viewer}
    </div>
  )
}

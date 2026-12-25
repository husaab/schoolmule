// src/components/media-library/MediaLibrary.tsx
// The school's shared photo and file drive: folders, a grid of files under day
// headings, search and filters (kept in the address), upload by button or by
// dropping files, and what can be done with the ticked ones. Files open over
// the page in the shared viewer.
'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import Link from 'next/link'
import {
  ArrowDownTrayIcon, ArrowsUpDownIcon, ArrowUpTrayIcon, BookmarkIcon, BookmarkSlashIcon, ChevronRightIcon, FolderArrowDownIcon, FolderIcon, FolderPlusIcon,
  MagnifyingGlassIcon, PencilSquareIcon, PhotoIcon, TrashIcon, UserGroupIcon, XMarkIcon,
} from '@heroicons/react/24/outline'
import MenuButton from '@/components/shared/MenuButton'
import { Button, inputClass, selectClass } from '@/components/shared/modalKit'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { useMediaViewer } from '@/components/media/useMediaViewer'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { downloadOne } from '@/lib/media/download'
import {
  canChange, childFolders, dateLine, folderPath, folderPathLabel, formatSize, groupItems, KINDS, readMediaQuery, SORTS, storageState, TOP,
} from '@/lib/media/library'
import { makePreview } from '@/lib/media/makePreview'
import type { ViewerFile } from '@/lib/mediaViewer'
import { actOnMedia, createMediaFolder, getMediaLink, listMediaFolders, listMediaPeople, updateMediaFolder, updateMediaItem } from '@/services/mediaLibraryService'
import type { MediaAction, MediaFolder, MediaItem, MediaLibraryStatus, MediaPerson, MediaSort } from '@/services/types/mediaLibrary'
import { mediaOwner, useMediaLibraryStore } from '@/store/useMediaLibraryStore'
import { useMediaUploadsStore } from '@/store/useMediaUploadsStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { ConfirmDialog, DetailsDialog, DownloadDialog, FolderNameDialog, MoveDialog } from './dialogs'
import MediaTile from './MediaTile'
import TrashView from './TrashView'
import { useMediaItems } from './useMediaItems'

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)
const count = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`

type Dialog =
  | { kind: 'folder'; folder: MediaFolder | null }
  | { kind: 'moveFolder'; folder: MediaFolder }
  | { kind: 'deleteFolder'; folder: MediaFolder }
  | { kind: 'details'; item: MediaItem }
  | { kind: 'move' | 'delete' | 'download'; items: MediaItem[] }

function StorageBar({ status }: { status: MediaLibraryStatus }) {
  const storage = storageState(status)
  const colour = storage.level === 'ok' ? 'bg-cyan-600' : storage.level === 'warn' ? 'bg-amber-600' : 'bg-rose-600'
  return (
    <div className="w-full sm:w-56">
      <p className="text-xs text-slate-600">{storage.label}, trash included</p>
      <div role="progressbar" aria-label="Storage used" aria-valuenow={storage.percent} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full rounded-full ${colour}`} style={{ width: `${storage.percent}%` }} />
      </div>
    </div>
  )
}

export default function MediaLibrary() {
  const user = useUserStore((s) => s.user)
  const { owner, status, loaded, failed, load } = useMediaLibraryStore()
  useEffect(() => { void load(true) }, [load, user?.id, user?.role])
  const mine = owner === mediaOwner(user)

  if (mine && status) return <Library key={owner} status={status} refreshStatus={() => void load(true)} />
  if (mine && failed && !loaded) {
    return <EmptyState icon={PhotoIcon} title="The Media Library couldn’t be opened" action={<Button type="button" variant="secondary" onClick={() => void load(true)}>Try again</Button>} />
  }
  if (mine && loaded) return <EmptyState icon={PhotoIcon} title="The Media Library isn’t on for your school" description="SchoolMule switches it on, one school at a time." />
  return <div className="flex justify-center py-24"><Spinner size="lg" /></div>
}

function Library({ status, refreshStatus }: { status: MediaLibraryStatus; refreshStatus: () => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const filters = useFilterParams()
  const { get, setParams } = filters
  const query = readMediaQuery(get)
  const inTrash = get('view') === 'trash'
  const [search, setSearch] = useDebouncedParam(filters, 'q')

  const [folders, setFolders] = useState<MediaFolder[] | null>(null)
  const [people, setPeople] = useState<MediaPerson[]>([])
  const list = useMediaItems(query, !inTrash)
  const [ticked, setTicked] = useState<Map<string, MediaItem>>(new Map())
  const lastTicked = useRef<string | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [dropping, setDropping] = useState(false)
  const [busy, setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const { open, append, close, viewer } = useMediaViewer()

  const loadFolders = useCallback(async () => {
    try {
      setFolders(await listMediaFolders())
    } catch (err) {
      setFolders((f) => f ?? [])
      notify(messageOf(err, 'The folders couldn’t be loaded'), 'error')
    }
  }, [notify])
  useEffect(() => {
    void loadFolders()
    listMediaPeople().then(setPeople, () => {})
  }, [loadFolders])

  // Moving to another folder or filter lets go of the ticks: nothing out of sight is ever changed.
  const place = JSON.stringify([query, inTrash])
  const [tickedAt, setTickedAt] = useState(place)
  if (tickedAt !== place) {
    setTickedAt(place)
    setTicked(new Map())
  }

  // New files show up as they land, together rather than one by one.
  const { reload } = list
  const here = query.folder
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const stop = useMediaUploadsStore.getState().onAdded((item) => {
      if (item.folderId !== here || timer) return
      timer = setTimeout(() => { timer = null; void reload(true); listMediaPeople().then(setPeople, () => {}) }, 1500)
    })
    return () => { stop(); if (timer) clearTimeout(timer) }
  }, [here, reload])

  // The next page as the end of the grid comes near.
  const { loadMore, next } = list
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = end.current
    if (!el || !next) return
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) void loadMore() }, { rootMargin: '1200px' })
    observer.observe(el)
    return () => observer.disconnect()
  }, [next, loadMore])

  const storage = storageState(status)
  const path = folderPath(folders ?? [], query.folder)
  const missing = Boolean(query.folder) && folders !== null && path.length === 0
  const shownFolders = query.q ? (folders ?? []).filter((f) => list.folderIds.includes(f.folderId)) : childFolders(folders ?? [], query.folder)
  const groups = useMemo(() => groupItems(list.items, query.sort, Boolean(query.q)), [list.items, query.sort, query.q])
  const filtering = Boolean(query.q || query.type || query.by)
  const folderHref = (id: string | null) => `/media-library?${new URLSearchParams({ folder: id ?? TOP, ...(get('sort') && { sort: get('sort') }), ...(get('dir') && { dir: get('dir') }) })}`

  const addFiles = (picked: File[]) => {
    if (picked.length === 0) return
    void useMediaUploadsStore.getState().add(picked, { folderId: query.folder, label: folderPathLabel(folders ?? [], query.folder) }, status)
  }
  const drop = {
    onDragOver: (e: DragEvent) => { if (!inTrash && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false) },
    onDrop: (e: DragEvent) => {
      if (inTrash || !e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      setDropping(false)
      // A dropped folder has no type and can't be read as a file.
      const entries = [...e.dataTransfer.items].filter((i) => i.kind === 'file')
      const isFolder = entries.map((i) => i.webkitGetAsEntry?.()?.isDirectory ?? false)
      if (isFolder.some(Boolean)) notify('Folders can’t be dropped. Open the folder and drop the files in it.', 'info')
      addFiles([...e.dataTransfer.files].filter((_, i) => !isFolder[i]))
    },
  }

  const afterChange = useCallback(() => {
    setTicked(new Map())
    void reload(true)
    void loadFolders()
    refreshStatus()
  }, [reload, loadFolders, refreshStatus])

  const act = async (action: MediaAction, items: MediaItem[], toFolderId?: string | null) => {
    // The server takes 500 at a time.
    for (let i = 0; i < items.length; i += 500) await actOnMedia(action, { itemIds: items.slice(i, i + 500).map((x) => x.itemId), toFolderId })
    afterChange()
  }
  const quick = async (action: 'pin' | 'unpin', items: MediaItem[]) => {
    setBusy(true)
    try {
      await act(action, items)
    } catch (err) {
      notify(messageOf(err, 'That didn’t work. Try again.'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const download = async (items: MediaItem[]) => {
    if (items.length > 1) { setDialog({ kind: 'download', items }); return }
    setBusy(true)
    try {
      await downloadOne(items[0].itemId)
    } catch (err) {
      notify(messageOf(err, 'The file couldn’t be downloaded'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const viewerFile = (item: MediaItem): ViewerFile => ({
    id: item.itemId,
    name: item.name,
    // What opens is the JPEG copy, whatever the photo is.
    mimeType: item.kind === 'pdf' ? 'application/pdf' : 'image/jpeg',
    fileName: item.kind === 'pdf' ? item.name : 'photo.jpg',
    resolve: async () => (await getMediaLink(item.itemId, 'view')).url,
    caption: item.caption,
    facts: `${dateLine(item)} · by ${item.addedBy.name}`,
    onDownload: () => void download([item]),
    onEdit: canChange(item, status) ? () => { close(); setDialog({ kind: 'details', item }) } : undefined,
  })
  const viewable = (item: MediaItem) => item.kind === 'pdf' || (item.kind === 'photo' && item.hasPreview)
  const openItem = (item: MediaItem) => {
    if (!viewable(item)) { setDialog({ kind: 'details', item }); return }
    const more = async () => {
      const page = await loadMore()
      if (page) append(page.items.filter(viewable).map(viewerFile), !page.next)
    }
    open(list.items.filter(viewable).map(viewerFile), item.itemId, undefined, next ? () => void more() : undefined)
  }
  const latestOpen = useRef(openItem)
  useEffect(() => { latestOpen.current = openItem })
  const onOpen = useCallback((item: MediaItem) => latestOpen.current(item), [])

  const { items } = list
  const onSelect = useCallback((item: MediaItem, range: boolean) => {
    const from = range && lastTicked.current ? items.findIndex((i) => i.itemId === lastTicked.current) : -1
    const to = items.findIndex((i) => i.itemId === item.itemId)
    lastTicked.current = item.itemId
    setTicked((before) => {
      const after = new Map(before)
      if (from >= 0) items.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((i) => after.set(i.itemId, i))
      else if (!after.delete(item.itemId)) after.set(item.itemId, item)
      return after
    })
  }, [items])

  // The upload bar takes the bottom of the page: the selection bar goes above it.
  const uploading = useMediaUploadsStore((state) => state.rows.length > 0)
  const chosen = [...ticked.values()]
  const locked = chosen.filter((i) => !canChange(i, status)).length
  const allLocked = locked > 0 && locked === chosen.length
  const lockedReason = !locked ? undefined
    : allLocked ? `Someone else added ${locked === 1 ? 'this file' : 'these files'}` : `Someone else added ${locked} of these files`
  const allPinned = chosen.length > 0 && chosen.every((i) => i.pinned)
  const barButton = 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div {...drop} className="relative min-h-[60vh]">
      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-slate-900 lg:text-3xl">Media Library</h1>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600">
            <UserGroupIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Every staff member with access to the Media Library sees every folder.
          </p>
        </div>
        <StorageBar status={status} />
      </header>

      {storage.level !== 'ok' && (
        <p role="status" className={`mb-4 rounded-xl border px-4 py-3 text-sm ${storage.level === 'full' ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
          {storage.level === 'full'
            ? 'The library is full, so nothing more can be added. Delete files and empty the trash to make room.'
            : `The library is ${storage.percent}% full. Deleting files and emptying the trash makes room.`}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav aria-label="Folder" className="w-full min-w-0 sm:w-auto sm:flex-1">
          <ol className="flex flex-wrap items-center gap-1 text-sm">
            <li><Link href={folderHref(null)} className="rounded-lg px-2 py-1.5 font-medium text-slate-700 hover:bg-white hover:text-cyan-800">All folders</Link></li>
            {inTrash && <li className="flex items-center gap-1"><ChevronRightIcon className="h-4 w-4 text-slate-400" aria-hidden="true" /><span aria-current="page" className="px-2 py-1.5 font-semibold text-slate-900">Trash</span></li>}
            {!inTrash && query.q && <li className="flex items-center gap-1"><ChevronRightIcon className="h-4 w-4 text-slate-400" aria-hidden="true" /><span aria-current="page" className="px-2 py-1.5 font-semibold text-slate-900">Search in every folder</span></li>}
            {!inTrash && !query.q && path.map((f, i) => (
              <li key={f.folderId} className="flex min-w-0 items-center gap-1">
                <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                {i === path.length - 1
                  ? <span aria-current="page" className="max-w-[16rem] truncate px-2 py-1.5 font-semibold text-slate-900">{f.name}</span>
                  : <Link href={folderHref(f.folderId)} className="max-w-[12rem] truncate rounded-lg px-2 py-1.5 font-medium text-slate-700 hover:bg-white hover:text-cyan-800">{f.name}</Link>}
              </li>
            ))}
          </ol>
        </nav>
        {!inTrash && (
          <>
            <Button type="button" variant="secondary" onClick={() => setParams({ view: 'trash', q: null })} aria-label="Trash" title="Trash"><TrashIcon className="h-4 w-4" /><span className="hidden sm:inline">Trash</span></Button>
            <Button type="button" variant="secondary" disabled={missing || Boolean(query.q)} onClick={() => setDialog({ kind: 'folder', folder: null })}><FolderPlusIcon className="h-4 w-4" />New folder</Button>
            <Button type="button" disabled={storage.level === 'full' || missing || Boolean(query.q)} onClick={() => picker.current?.click()}><ArrowUpTrayIcon className="h-4 w-4" />Upload</Button>
            <input
              ref={picker} type="file" multiple hidden accept={status.accept.join(',')} aria-label="Files to upload"
              onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = '' }}
            />
          </>
        )}
      </div>

      {inTrash ? <TrashView status={status} onChanged={afterChange} /> : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto]">
            <div className="relative col-span-2 lg:col-span-1">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search names, captions and folders" aria-label="Search the library" className={`${inputClass} bg-white pl-9`} />
            </div>
            <select aria-label="Type" value={query.type} onChange={(e) => setParams({ type: e.target.value })} className={`${selectClass} bg-white`}>
              <option value="">All types</option>
              {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
            <select aria-label="Added by" value={query.by} onChange={(e) => setParams({ by: e.target.value })} className={`${selectClass} bg-white`}>
              <option value="">Added by anyone</option>
              {people.map((p) => <option key={p.userId} value={p.userId ?? ''}>{p.name}</option>)}
            </select>
            <select aria-label="Sort by" value={query.sort} onChange={(e) => setParams({ sort: e.target.value as MediaSort, dir: null })} className={`${selectClass} bg-white`}>
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <Button type="button" variant="secondary" onClick={() => setParams({ dir: query.dir === 'asc' ? 'desc' : 'asc' })}>
              <ArrowsUpDownIcon className="h-4 w-4" />{SORTS.find((s) => s.value === query.sort)![query.dir]}
            </Button>
          </div>

          {shownFolders.length > 0 && !(query.type || query.by) && (
            <ul aria-label="Folders" className="mb-6 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {shownFolders.map((f) => (
                <li key={f.folderId} className="flex items-center rounded-xl border border-slate-200 bg-white transition-colors hover:border-cyan-300">
                  <Link href={folderHref(f.folderId)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                    <FolderIcon className="h-5 w-5 shrink-0 text-cyan-700" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-800">{f.name}</span>
                      {query.q && f.parentId && <span className="block truncate text-xs text-slate-500">in {folderPathLabel(folders ?? [], f.parentId)}</span>}
                    </span>
                  </Link>
                  {canChange(f, status) && (
                    <MenuButton label={`Options for ${f.name}`} items={[
                      { key: 'rename', label: 'Rename', icon: PencilSquareIcon, onSelect: () => setDialog({ kind: 'folder', folder: f }) },
                      { key: 'move', label: 'Move', icon: FolderArrowDownIcon, onSelect: () => setDialog({ kind: 'moveFolder', folder: f }) },
                      { key: 'delete', label: 'Delete', icon: TrashIcon, danger: true, onSelect: () => setDialog({ kind: 'deleteFolder', folder: f }) },
                    ]} />
                  )}
                </li>
              ))}
            </ul>
          )}

          {list.loading && <div className="flex justify-center py-16" role="status" aria-label="Loading files"><Spinner size="lg" /></div>}
          {list.error && items.length === 0 && (
            <EmptyState icon={PhotoIcon} title={missing ? 'This folder isn’t here any more' : list.error} action={missing
              ? <Link href={folderHref(null)} className="text-sm font-medium text-cyan-700 underline">Go to all folders</Link>
              : <Button type="button" variant="secondary" onClick={() => void reload()}>Try again</Button>} />
          )}
          {!list.loading && !list.error && items.length === 0 && (filtering
            ? <EmptyState icon={MagnifyingGlassIcon} title="Nothing matches" description={query.q ? 'Try another word, or fewer filters.' : 'No files of this kind in this folder.'} action={<Button type="button" variant="secondary" onClick={() => { setSearch(''); setParams({ q: null, type: null, by: null }) }}>Clear filters</Button>} />
            : (
              <EmptyState
                icon={PhotoIcon} className="rounded-2xl border-2 border-dashed border-slate-300 bg-white"
                title={shownFolders.length ? 'No files here, only folders' : 'Nothing here yet'}
                description="Drop photos, PDFs or Office files on this page, or choose Upload. Photos keep their full quality."
              />
            ))}

          <div className="space-y-6">
            {groups.map((group, i) => (
              <section key={`${group.key}-${i}`} aria-label={group.label ?? 'Files'} className="[contain-intrinsic-size:auto_600px] [content-visibility:auto]">
                {group.label && <h2 className="mb-2 text-sm font-semibold text-slate-700">{group.label}</h2>}
                <ul className="grid grid-cols-3 gap-2 p-1 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] sm:gap-3">
                  {group.items.map((item) => (
                    <MediaTile key={item.itemId} item={item} selected={ticked.has(item.itemId)} selecting={ticked.size > 0} onOpen={onOpen} onSelect={onSelect} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          {next && (
            <div ref={end} className="flex justify-center py-8">
              {list.error ? <Button type="button" variant="secondary" onClick={() => void loadMore()}>{list.error} Try again</Button> : <Spinner size="md" />}
            </div>
          )}
        </>
      )}

      {chosen.length > 0 && !inTrash && (
        <div role="toolbar" aria-label="Selected files" className={`sticky ${uploading ? 'bottom-44 sm:bottom-24' : 'bottom-20'} z-20 mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl`}>
          <button type="button" onClick={() => setTicked(new Map())} aria-label="Unselect all" title="Unselect all" className={barButton}><XMarkIcon className="h-5 w-5" /></button>
          <span className="px-1 text-sm font-semibold text-slate-900" role="status">{chosen.length} selected · {formatSize(chosen.reduce((sum, i) => sum + i.sizeBytes, 0))}</span>
          {chosen.length < items.length && <button type="button" className={barButton} onClick={() => setTicked(new Map(items.map((i) => [i.itemId, i])))}>Select {next ? `the ${items.length} shown` : `all ${items.length}`}</button>}
          <button type="button" className={barButton} disabled={busy} onClick={() => void download(chosen)}><ArrowDownTrayIcon className="h-5 w-5" />Download</button>
          {chosen.length === 1 && <button type="button" className={barButton} onClick={() => setDialog({ kind: 'details', item: chosen[0] })}><PencilSquareIcon className="h-5 w-5" />Details</button>}
          {!allLocked && (
            <>
              <button type="button" className={barButton} disabled={busy || locked > 0} title={lockedReason} onClick={() => setDialog({ kind: 'move', items: chosen })}><FolderArrowDownIcon className="h-5 w-5" />Move</button>
              <button type="button" className={barButton} disabled={busy || locked > 0} title={lockedReason} onClick={() => void quick(allPinned ? 'unpin' : 'pin', chosen)}>
                {allPinned ? <BookmarkSlashIcon className="h-5 w-5" /> : <BookmarkIcon className="h-5 w-5" />}{allPinned ? 'Unpin' : 'Pin'}
              </button>
              <button type="button" className={`${barButton} text-rose-700`} disabled={busy || locked > 0} title={lockedReason} onClick={() => setDialog({ kind: 'delete', items: chosen })}><TrashIcon className="h-5 w-5" />Delete</button>
            </>
          )}
          {locked > 0 && <p className="w-full px-2 pb-1 text-center text-xs text-slate-500">{lockedReason}, so you can only download {locked === 1 && allLocked ? 'it' : 'them'}.</p>}
        </div>
      )}

      {dropping && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-cyan-900/20 p-6 backdrop-blur-sm">
          <p className="rounded-2xl border-2 border-dashed border-cyan-600 bg-white px-8 py-6 text-base font-semibold text-cyan-900 shadow-xl">
            Drop to add to {folderPathLabel(folders ?? [], query.folder)}
          </p>
        </div>
      )}

      {viewer}

      {dialog?.kind === 'folder' && (
        <FolderNameDialog
          folder={dialog.folder} where={folderPathLabel(folders ?? [], query.folder)} onClose={() => setDialog(null)}
          onSave={async (name) => {
            if (dialog.folder) await updateMediaFolder(dialog.folder.folderId, { name })
            else await createMediaFolder(name, query.folder)
            await loadFolders()
          }}
        />
      )}
      {dialog?.kind === 'moveFolder' && (
        <MoveDialog
          title={`Move ${dialog.folder.name}`} folders={folders ?? []} moving={dialog.folder.folderId} from={dialog.folder.parentId} onClose={() => setDialog(null)}
          onMove={async (parentId) => { await updateMediaFolder(dialog.folder.folderId, { parentId }); await loadFolders() }}
        />
      )}
      {dialog?.kind === 'deleteFolder' && (
        <ConfirmDialog
          title={`Delete ${dialog.folder.name}?`} action="Delete folder" onClose={() => setDialog(null)}
          onConfirm={async () => { await actOnMedia('trash', { folderIds: [dialog.folder.folderId] }); afterChange() }}
        >
          The folder and everything in it go to the trash for everyone. It can be restored for {status.trashDays} days.
        </ConfirmDialog>
      )}
      {dialog?.kind === 'details' && (
        <DetailsDialog
          key={dialog.item.itemId} item={dialog.item} where={folderPathLabel(folders ?? [], dialog.item.folderId)} editable={canChange(dialog.item, status)} onClose={() => setDialog(null)}
          onSave={async (patch) => {
            const item = await updateMediaItem(dialog.item.itemId, patch)
            // A new date or name can move it in the list.
            if ((patch.takenAt !== undefined && query.sort === 'taken') || (patch.name && query.sort === 'name')) void reload(true)
            else list.replace(item)
            setTicked(new Map())
          }}
          onMakePreview={dialog.item.kind === 'photo' && !dialog.item.hasPreview && canChange(dialog.item, status) ? async () => {
            const item = await makePreview(dialog.item)
            if (item) list.replace(item)
            else void reload(true)
            refreshStatus()
          } : null}
        />
      )}
      {dialog?.kind === 'move' && (
        <MoveDialog title={`Move ${count(dialog.items.length)}`} folders={folders ?? []} moving={null} from={query.q ? '' : query.folder} onClose={() => setDialog(null)} onMove={(to) => act('move', dialog.items, to)} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog title={`Delete ${count(dialog.items.length)}?`} action="Delete" onClose={() => setDialog(null)} onConfirm={() => act('trash', dialog.items)}>
          {dialog.items.length === 1 ? 'It goes' : 'They go'} to the trash for everyone and can be restored for {status.trashDays} days.
        </ConfirmDialog>
      )}
      {dialog?.kind === 'download' && <DownloadDialog items={dialog.items} onClose={() => setDialog(null)} />}
    </div>
  )
}

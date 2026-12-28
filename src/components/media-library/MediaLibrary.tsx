// src/components/media-library/MediaLibrary.tsx
// The school's photo and file drive: what this person added and what is shared
// with them (everything, for someone who manages it). The folder tree on the left, the
// open place in the middle as a grid or a list, details on the right. Selecting,
// dragging, the menus and the keyboard all end in the same few actions
// (useActions); where things stand is worked out in lib/media/grid.
'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import {
  ArrowDownIcon, ArrowDownTrayIcon, ArrowsUpDownIcon, ArrowUpIcon, ArrowUturnLeftIcon, ArrowUpTrayIcon, BookmarkIcon, BookmarkSlashIcon, CheckCircleIcon, ChevronRightIcon,
  ClipboardIcon, CommandLineIcon, EyeSlashIcon, LinkIcon, UserPlusIcon, DocumentArrowUpIcon, EllipsisHorizontalIcon, HeartIcon, EyeIcon, FolderArrowDownIcon, FolderOpenIcon, FolderPlusIcon, InformationCircleIcon, ListBulletIcon,
  MagnifyingGlassIcon, PencilSquareIcon, PhotoIcon, PlusIcon, ScissorsIcon, Squares2X2Icon, TrashIcon, UserGroupIcon, XMarkIcon,
} from '@heroicons/react/24/outline'
import PageHeader, { PAGE_BODY, PAGE_GUTTER, PAGE_LEAD } from '@/components/shell/PageHeader'
import MenuButton from '@/components/shared/MenuButton'
import { Button, inputClass, selectClass } from '@/components/shared/modalKit'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { useMediaViewer } from '@/components/media/useMediaViewer'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { useMediaView } from '@/hooks/useMediaView'
import { useScreen } from '@/hooks/useScreen'
import { cornerPlace } from '@/lib/media/corner'
import { downloadOne } from '@/lib/media/download'
import { reviewLine } from '@/lib/media/albums'
import { mediaLinkPath } from '@/lib/media/links'
import { layoutGrid, step, type Arrow } from '@/lib/media/grid'
import {
  canChange, checkUpload, childFolders, comesFromSharing, dateLine, folderPath, folderPathLabel, formatSize, homeName, isFolderOpen, isInside, KINDS, mayAddTo, placeOf, readMediaQuery, SHARED_NAME, sharedFolders,
  SORTS, storageState, TOP, topFolders, VIEWS, type UploadCheck,
} from '@/lib/media/library'
import { belongs, insertItems, replaceItem, sectionsOf, totalOf } from '@/lib/media/listState'
import { makePreview } from '@/lib/media/makePreview'
import { foldersFor, readFolderInput, readPasted, type PickedGroup } from '@/lib/media/pickedFiles'
import {
  folderKey, idOf, isEmpty, isFolderKey, isSelected, itemKey, NOTHING, selectAll, selectedCount, selectOnly, selectRange, selectTouched, setMany, targetOf, toggle, type MediaKey, type Selection,
} from '@/lib/media/selection'
import { isActive } from '@/lib/media/uploadQueue'
import { countOf, videoLength } from '@/lib/media/words'
import type { ViewerFile } from '@/lib/mediaViewer'
import { countMediaPlace, createMediaFolder, emptyMediaTrash, ensureMediaFolders, getMediaLink, listMediaDownload, listMediaFolders, listMediaPeople, lookAtMediaItems, retryMediaVideo } from '@/services/mediaLibraryService'
import type { MediaFolder, MediaItem, MediaLibraryStatus, MediaPerson, MediaSort, MediaTarget } from '@/services/types/mediaLibrary'
import { useCornerStore } from '@/store/useCornerStore'
import { useMediaJobsStore } from '@/store/useMediaJobsStore'
import { mediaOwner, useMediaLibraryStore } from '@/store/useMediaLibraryStore'
import { useMediaUploadsStore } from '@/store/useMediaUploadsStore'
import { useUserStore } from '@/store/useUserStore'
import FamiliesDialog from './FamiliesDialog'
import DetailsPanel, { useFolderSummary, type Subject } from './DetailsPanel'
import { AudienceDialog, BigUploadDialog, ConfirmDialog, DetailsDialog, FolderNameDialog, MoveDialog } from './dialogs'
import FolderTree, { PLACES } from './FolderTree'
import CrumbBox from './CrumbBox'
import MediaGrid from './MediaGrid'
import { listColumns, Picture, type Column, type FolderCard } from './MediaTile'
import PointMenu, { type MenuAt, type MenuItem } from './PointMenu'
import ShareDialog from './ShareDialog'
import ShortcutsDialog, { ctrl } from './ShortcutsDialog'
import { useActions } from './useActions'
import { useFileDrop } from './useFileDrop'
import { useMediaItems } from './useMediaItems'
import { usePointer } from './usePointer'
import UndoMessage from './UndoMessage'

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)
const idOfDrop = (drop: string): string | null => (drop === TOP ? null : drop)

type Dialog =
  | { kind: 'newFolder'; selection: Selection | null }
  | { kind: 'details'; item: MediaItem }
  | { kind: 'move'; selection: Selection }
  | { kind: 'erase'; selection: Selection; files: number; folders: number }
  | { kind: 'empty'; files: number; folders: number; asOf: string }
  | { kind: 'share'; target: MediaTarget; what: string; link: string | null }
  | { kind: 'families'; folder: { folderId: string; name: string } }
  | { kind: 'shortcuts' }
  | { kind: 'bigUpload'; check: UploadCheck; groups: PickedGroup[]; to: string | null }

/** How often an open page asks whether what it may show has changed, and how soon its picture links (an hour at most) are renewed. */
const ASK_MS = 20_000
const RENEW_MS = 25 * 60_000

function StorageBar({ status }: { status: MediaLibraryStatus }) {
  const storage = storageState(status)
  const colour = storage.level === 'ok' ? 'bg-slate-500' : storage.level === 'warn' ? 'bg-amber-600' : 'bg-rose-600'
  return (
    <span className="inline-flex items-center gap-2" title="Trash included">
      <span role="progressbar" aria-label="Storage used, trash included" aria-valuenow={storage.percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
        <span className={`block h-full rounded-full ${colour}`} style={{ width: `${storage.percent}%` }} />
      </span>
      {storage.label}
    </span>
  )
}

/** The page before (or instead of) the library itself. */
const Frame = ({ children }: { children: ReactNode }) => (
  <>
    <PageHeader title="Media Library" />
    <div className={PAGE_BODY}>{children}</div>
  </>
)

export default function MediaLibrary() {
  const user = useUserStore((s) => s.user)
  const { owner, status, loaded, on, failed, load } = useMediaLibraryStore()
  useEffect(() => { void load(true) }, [load, user?.id, user?.role])
  useEffect(() => {
    if (!on) return
    const ask = () => { if (document.visibilityState === 'visible') void load(true) }
    const timer = setInterval(ask, ASK_MS)
    window.addEventListener('focus', ask)
    return () => { clearInterval(timer); window.removeEventListener('focus', ask) }
  }, [on, load])
  const mine = owner === mediaOwner(user)

  if (mine && status) return <Library key={owner} userId={user.id} status={status} refreshStatus={() => void load(true)} />
  if (mine && failed && !loaded) {
    return <Frame><EmptyState icon={PhotoIcon} title="The Media Library couldn’t be opened" action={<Button type="button" variant="secondary" onClick={() => void load(true)}>Try again</Button>} /></Frame>
  }
  if (mine && loaded && on) return <Frame><EmptyState icon={UserGroupIcon} title="Nothing is shared with you now" description="When someone shares a photo, file or folder with you, it shows here." /></Frame>
  if (mine && loaded) return <Frame><EmptyState icon={PhotoIcon} title="The Media Library isn’t on for your school" description="SchoolMule switches it on, one school at a time." /></Frame>
  return <Frame><div className="flex justify-center py-24"><Spinner size="lg" /></div></Frame>
}

const BAR_BUTTON = 'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-700 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-40'
/** Between a click on a selected name and its box: long enough for a second click to open it instead. */
const RENAME_MS = 500
const TOGGLE = 'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border text-slate-600 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

function Library({ userId, status, refreshStatus }: { userId: string | null | undefined; status: MediaLibraryStatus; refreshStatus: () => void }) {
  const router = useRouter()
  const filters = useFilterParams({ transient: ['show', 'open'] })
  const { get, setParams } = filters
  const placeKey = JSON.stringify(readMediaQuery(get, status.canOwn))
  const query = useMemo(() => readMediaQuery(get, status.canOwn), [placeKey]) // eslint-disable-line react-hooks/exhaustive-deps -- the same place is the same query
  const [search, setSearch] = useDebouncedParam(filters, 'q')
  const [look, setLook] = useMediaView(userId)
  const screen = useScreen()
  const inTrash = query.view === 'trash'
  const folderOpen = isFolderOpen(query)
  const home = homeName(status)

  // ─── What is here ───
  const [folders, setFolders] = useState<MediaFolder[] | null>(null)
  const [people, setPeople] = useState<MediaPerson[]>([])
  const list = useMediaItems(query)
  const sayRef = useRef<(text: string, extra?: { bad?: boolean }) => void>(() => {})
  const loadFolders = useCallback(async () => {
    try {
      setFolders(await listMediaFolders())
    } catch (err) {
      setFolders((f) => f ?? [])
      sayRef.current(messageOf(err, 'The folders couldn’t be loaded'), { bad: true })
    }
  }, [])
  useEffect(() => {
    void loadFolders()
    listMediaPeople().then(setPeople, () => {})
  }, [loadFolders])
  const all = useMemo(() => folders ?? [], [folders])
  // Something was shared with them, changed or taken away, or the pictures' links are running out: read it again.
  const { refresh } = list
  const stamp = useRef(status.stamp)
  useEffect(() => {
    if (stamp.current === status.stamp) return
    stamp.current = status.stamp
    void refresh()
    void loadFolders()
  }, [status.stamp, refresh, loadFolders])
  useEffect(() => {
    let read = Date.now()
    const renew = () => {
      if (document.visibilityState !== 'visible' || Date.now() - read < RENEW_MS) return
      read = Date.now()
      void refresh()
    }
    const timer = setInterval(renew, 60_000)
    document.addEventListener('visibilitychange', renew)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', renew) }
  }, [refresh])

  const cards = useMemo((): FolderCard[] => {
    if (inTrash) return list.deleted.map((f) => ({ folderId: f.folderId, name: f.name, by: '', detail: `${countOf({ files: f.files, folders: 0 })}, deleted ${new Date(f.deletedAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}`, shared: null, sharedBy: null, drop: false }))
    const sharedView = query.view === 'shared'
    if ((query.view && !sharedView) || query.type || query.by) return []
    const here = sharedView ? sharedFolders(all) : query.q ? all.filter((f) => list.folderIds.includes(f.folderId)) : query.folder ? childFolders(all, query.folder) : topFolders(all, status)
    return here.map((f) => ({
      folderId: f.folderId, name: f.name, by: f.createdBy.name, shared: f.shared, families: f.families, sharedBy: sharedView ? f.sharedBy : null, drop: f.canAdd,
      detail: sharedView ? f.sharedBy && `Shared by ${f.sharedBy}` : query.q && f.parentId ? `in ${folderPathLabel(all, f.parentId)}` : null,
    }))
  }, [inTrash, list.deleted, list.folderIds, all, query, status])
  const { items } = list
  const sections = useMemo(() => sectionsOf({ items, next: list.next, outline: list.outline, edge: null }, query), [items, list.next, list.outline, query])
  const total = cards.length + totalOf(sections)
  const order = useMemo(() => [...cards.map((c) => folderKey(c.folderId)), ...items.map((i) => itemKey(i.itemId))], [cards, items])
  const indexOf = useMemo(() => new Map(order.map((key, i) => [key, i])), [order])
  const itemAt = (key: MediaKey) => items[(indexOf.get(key) ?? -1) - cards.length]

  // ─── Where it stands ───
  const [width, setWidth] = useState(800)
  const listView = look.view === 'list'
  const columns = useMemo((): Column[] => {
    if (width < 480) return []
    if (inTrash) return ['deleted', 'size', 'person']
    if (query.view === 'shared') return width < 720 ? ['sharedBy', 'size'] : ['sharedBy', 'taken', 'size']
    return width < 720 ? ['taken', 'size'] : width < 860 ? ['taken', 'added', 'size'] : ['taken', 'added', 'size', 'person']
  }, [width, inTrash, query.view])
  const layout = useMemo(() => layoutGrid({ width, view: look.view, tileMin: look.large ? 210 : 132, folders: cards.length, sections }), [width, look.view, look.large, cards.length, sections])

  // ─── The selection ───
  const [selection, setSelection] = useState<Selection>(NOTHING)
  const [currentKey, setCurrentKey] = useState<MediaKey | null>(null)
  const [renaming, setRenaming] = useState<MediaKey | null>(null)
  /** The open folder, while its name above the files is being changed. */
  const [naming, setNaming] = useState<string | null>(null)
  const [at, setAt] = useState(placeKey)
  // Another folder or filter lets go of it: nothing out of sight is ever changed.
  if (at !== placeKey) {
    setAt(placeKey)
    setSelection(NOTHING)
    setCurrentKey(null)
    setRenaming(null)
  }
  const selecting = !isEmpty(selection)
  const current = Math.max(0, currentKey === null ? 0 : (indexOf.get(currentKey) ?? 0))
  const [cut, setCut] = useState<{ selection: Selection; place: string; what: string; query: typeof query; moving: ReadonlySet<string> } | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [menu, setMenu] = useState<MenuAt | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])

  const actions = useActions({ query, list, folders: all, setFolders: (change) => setFolders((f) => change(f ?? [])), loadFolders, status, refreshStatus })
  const { say, act, undo } = actions
  useEffect(() => { sayRef.current = say })

  const pickedItems = useMemo(() => (selecting ? items.filter((i) => isSelected(selection, itemKey(i.itemId))) : []), [selecting, selection, items])
  const pickedCards = useMemo(() => (selecting ? cards.filter((c) => isSelected(selection, folderKey(c.folderId))) : []), [selecting, selection, cards])
  const pickedFolders = useMemo(() => all.filter((f) => pickedCards.some((c) => c.folderId === f.folderId)), [all, pickedCards])
  const folderSummary = useFolderSummary(!inTrash && !selection.all ? pickedCards.map((c) => c.folderId) : [])
  const picked = {
    count: selectedCount(selection),
    folders: selection.all ? selection.all.folders - [...selection.keys].filter(isFolderKey).length : pickedCards.length,
    files: selection.all ? selection.all.files - [...selection.keys].filter((k) => !isFolderKey(k)).length : selection.keys.size - pickedCards.length,
    // A folder taken out again: what is inside it isn't known here, so no size.
    bytes: selection.all
      ? [...selection.keys].some(isFolderKey) ? null : selection.all.bytes - [...selection.keys].reduce((sum, k) => sum + (itemAt(k)?.sizeBytes ?? 0), 0)
      : pickedCards.length && !inTrash && !folderSummary ? null : pickedItems.reduce((sum, i) => sum + i.sizeBytes, folderSummary?.bytes ?? 0),
    allPinned: selection.all ? selection.all.allPinned : pickedItems.length > 0 && pickedItems.every((i) => i.pinned),
  }
  const locked = selection.all
    ? selection.all.lockedFiles + selection.all.lockedFolders
    : pickedItems.filter((i) => !canChange(i, status)).length + pickedFolders.filter((f) => !canChange(f, status)).length
  /** Nothing of it is theirs to change. Some of it: that part is done, and what was left is said. */
  const lockedOut = selecting && locked >= picked.count ? (inTrash ? 'Someone else added this' : 'You can view this but not change it') : null
  const notMineToShare = !status.canOwn || (selecting && !selection.all && ![...pickedItems, ...pickedFolders].some((x) => x.canShare))
    ? 'Only the person who added this, or an admin, can share it' : null
  const what = countOf(picked, !selection.all && pickedItems.length > 0 && pickedItems.every((i) => i.kind === 'photo'))

  const everything = async () => {
    if (total === 0) return
    if (list.next === null) { setSelection(selectAll(order, null)); return }
    try {
      const summary = await countMediaPlace(query)
      setSelection((s) => (placeNow.current === placeKey ? selectAll(order, summary) : s))
    } catch (err) {
      say(messageOf(err, 'Everything here couldn’t be selected. Try again.'), { bad: true })
    }
  }
  const placeNow = useRef(placeKey)
  useEffect(() => { placeNow.current = placeKey })

  const pickDay = async (key: string) => {
    const section = sections.find((s) => s.key === key)
    if (!section) return
    const end = section.start + section.count
    if (items.length < end && !selection.all) await list.loadUntil((have) => have.length >= end)
    if (placeNow.current !== placeKey) return
    const keys = list.now().items.slice(section.start, end).map((i) => itemKey(i.itemId))
    setSelection((s) => setMany(s, keys, !keys.every((k) => isSelected(s, k))))
  }

  // ─── Going places ───
  const go = (to: { folder: string | null } | { view: string }) => {
    const params = new URLSearchParams('view' in to ? { view: to.view } : { folder: to.folder ?? TOP })
    for (const keep of ['sort', 'dir']) if (get(keep)) params.set(keep, get(keep))
    router.push(`/media-library?${params}`)
    window.scrollTo(0, 0)
  }
  const path = folderPath(all, query.folder)
  const here = folderOpen ? path[path.length - 1] : undefined
  const album = [...path].reverse().find((f) => f.families?.own)
  const missing = Boolean(query.folder) && folders !== null && path.length === 0
  const [openFolders, setOpenFolders] = useState<ReadonlySet<string>>(new Set())
  // The way to the open folder is open in the tree.
  const wayIn = path.slice(0, -1).map((f) => f.folderId).join()
  const [shownWay, setShownWay] = useState('')
  if (wayIn !== shownWay) {
    setShownWay(wayIn)
    if (wayIn) setOpenFolders(new Set([...openFolders, ...wayIn.split(',')]))
  }
  const toggleFolder = (id: string) => setOpenFolders((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next })

  // ─── Adding files ───
  const storage = storageState(status)
  const addable = folderOpen && !missing && mayAddTo(all, query.folder, status)
  const mayAdd = storage.level !== 'full' && addable
  const whyNot = !folderOpen || missing ? 'Open a folder first' : !addable ? 'You can view this folder but not add to it' : null
  const filePicker = useRef<HTMLInputElement>(null)
  const folderPicker = useRef<HTMLInputElement>(null)
  const [folderUpload, setFolderUpload] = useState(false)
  useEffect(() => { setFolderUpload('webkitdirectory' in HTMLInputElement.prototype && !window.matchMedia('(pointer: coarse)').matches) }, [])

  const upload = async (groups: PickedGroup[], to: string | null, asked = false) => {
    const count = groups.reduce((n, g) => n + g.files.length, 0)
    const paths = foldersFor(groups)
    if (count === 0 && paths.length === 0) return
    if (storage.level === 'full') { say('The library is full. Delete files and empty the trash to make room.', { bad: true }); return }
    if (!asked) {
      const waiting = useMediaUploadsStore.getState().rows.reduce((sum, r) => sum + (isActive(r) && !r.itemId ? r.size : 0), 0)
      const check = checkUpload(groups.flatMap((g) => g.files), status, waiting)
      if (!check.fits || check.big) { setDialog({ kind: 'bigUpload', check, groups, to }); return }
    }
    try {
      const ids = new Map<string, string>()
      for (let i = 0; i < paths.length; i += 1000) {
        const part = paths.slice(i, i + 1000)
        const made = await ensureMediaFolders(to, part)
        part.forEach((p, n) => ids.set(JSON.stringify(p), made[n]))
      }
      if (paths.length) void loadFolders()
      const base = folderPathLabel(all, to, home)
      if (count === 0) { say(paths.length === 1 ? `${paths[0][0]} added. It has no files in it.` : `${paths.length} folders added. They have no files in them.`); return }
      void useMediaUploadsStore.getState().addAll(
        groups.filter((g) => g.files.length).map((g) => ({ files: g.files, to: { folderId: g.path.length ? ids.get(JSON.stringify(g.path))! : to, label: [to ? base : null, ...g.path].filter(Boolean).join(' / ') || base } })), status,
      )
    } catch (err) {
      say(messageOf(err, 'The folder couldn’t be added'), { bad: true })
    }
  }
  const addHere = (groups: PickedGroup[]) => {
    if (groups.every((g) => g.files.length === 0 && g.path.length === 0)) return
    if (whyNot) { say(folderOpen && !missing ? `${whyNot}.` : 'Open a folder first, then add files to it.', { bad: true }); return }
    void upload(groups, query.folder)
  }
  const dropping = useFileDrop(!inTrash && !dialog, (groups, folder) => {
    if (folder === null) addHere(groups)
    else if (!mayAddTo(all, idOfDrop(folder), status)) say('You can view that folder but not add to it.', { bad: true })
    else void upload(groups, idOfDrop(folder))
  })

  // New files show up as they land, a few together.
  const { edit } = list
  useEffect(() => {
    let landed: MediaItem[] = []
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = useMediaUploadsStore.getState().onAdded((item) => {
      if (!belongs(item, query)) return
      landed.push(item)
      timer ??= setTimeout(() => {
        const some = landed
        landed = []
        timer = undefined
        edit((s) => (s.loading ? s : insertItems(s, some, query)))
        setPeople((was) => (some.every((i) => was.some((p) => p.userId === i.addedBy.userId)) ? was : [...was, ...some.slice(0, 1).map((i) => i.addedBy)]))
      }, 400)
    })
    return () => { stop(); clearTimeout(timer) }
  }, [query, edit])

  // A video being made ready: asked about until it plays.
  const preparing = items.filter((i) => i.video?.state === 'preparing').slice(0, 50).map((i) => i.itemId).join(',')
  useEffect(() => {
    if (!preparing || inTrash) return
    const timer = setInterval(() => {
      if (document.hidden) return
      void lookAtMediaItems(preparing.split(',')).then((now) => now.filter((i) => i.video?.state !== 'preparing').forEach((i) => edit((s) => replaceItem(s, i, query))), () => {})
    }, 8000)
    return () => clearInterval(timer)
  }, [preparing, inTrash, edit, query])

  // The next page before the end of what is loaded comes near; far down, bigger ones.
  const { loadMore, next } = list
  const seen = useRef(0)
  const onSeen = useCallback((last: number) => {
    seen.current = last
    const have = list.now().items.length + cards.length
    if (list.now().next && !list.now().error && last > have - 60) void loadMore(last > have + 100 ? 200 : undefined)
  }, [list.now, cards.length, loadMore]) // eslint-disable-line react-hooks/exhaustive-deps -- `list` is new each time, `now` never is
  useEffect(() => { onSeen(seen.current) }, [items.length, next, onSeen])

  // ─── Opening ───
  const { open, append, close, viewer } = useMediaViewer()
  const canEdit = (item: MediaItem) => !inTrash && canChange(item, status)
  const viewable = (item: MediaItem) => !inTrash && (item.kind === 'pdf' || (item.kind === 'photo' && item.hasPreview) || (item.kind === 'video' && item.video?.state !== 'failed'))
  const viewerFile = (item: MediaItem): ViewerFile => ({
    id: item.itemId,
    name: item.name,
    // What opens is the JPEG copy, whatever the photo is.
    mimeType: item.kind === 'pdf' ? 'application/pdf' : 'image/jpeg',
    kind: item.kind === 'video' ? 'video' : undefined,
    poster: item.kind === 'video' ? item.thumbUrl : undefined,
    fileName: item.kind === 'pdf' ? item.name : 'photo.jpg',
    resolve: () => getMediaLink(item.itemId, 'view'),
    caption: item.caption,
    facts: `${dateLine(item)} · by ${item.addedBy.name}${item.video?.durationMs ? ` · ${videoLength(item.video.durationMs)}` : ''}`,
    onDownload: () => void downloadOne(item.itemId).catch((err) => say(messageOf(err, 'The file couldn’t be downloaded'), { bad: true })),
    onEdit: canEdit(item) ? () => { close(); setDialog({ kind: 'details', item }) } : undefined,
  })
  const openKey = (key: MediaKey) => {
    if (isFolderKey(key)) {
      if (inTrash) say('Restore this folder to open it.')
      else go({ folder: idOf(key) })
      return
    }
    const item = itemAt(key)
    if (!item) return
    if (!viewable(item)) { setDialog({ kind: 'details', item }); return }
    const more = async () => {
      const page = await loadMore()
      if (page) append(page.items.filter(viewable).map(viewerFile), !page.next)
    }
    open(items.filter(viewable).map(viewerFile), item.itemId, undefined, next ? () => void more() : undefined)
  }

  // ─── What can be done ───
  const download = async (sel: Selection) => {
    const keys = [...sel.keys]
    if (!sel.all && keys.length === 1 && !isFolderKey(keys[0])) {
      await downloadOne(idOf(keys[0])).catch((err) => say(messageOf(err, 'The file couldn’t be downloaded'), { bad: true }))
      return
    }
    const target = targetOf(sel, query)
    await useMediaJobsStore.getState().download(what, () => listMediaDownload(target))
  }
  const trash = (sel: Selection) => {
    setSelection(NOTHING)
    void act('trash', sel)
  }
  const move = (sel: Selection, folderId: string | null) => {
    setSelection(NOTHING)
    setCut(null)
    void act('move', sel, { toFolderId: folderId, name: folderId ? all.find((f) => f.folderId === folderId)?.name ?? 'the folder' : home })
  }
  const pin = (sel: Selection) => void act(picked.allPinned ? 'unpin' : 'pin', sel)
  const restore = (sel: Selection) => {
    setSelection(NOTHING)
    void act('restore', sel)
  }
  const cutNow = () => {
    if (!selecting || inTrash || lockedOut) return
    setCut({ selection, place: placeKey, what, query, moving: new Set(pickedCards.map((c) => c.folderId)) })
    // The last thing cut or copied is what Paste brings: an older picture mustn't come instead.
    void navigator.clipboard?.writeText(what).catch(() => {})
    say(`${what} cut. Open a folder and paste.`)
  }
  const paste = () => {
    if (!cut) return
    if (whyNot) { say(folderOpen && !missing ? `${whyNot}.` : 'Open a folder first, then paste.', { bad: true }); return }
    if (cut.query.folder === query.folder && isFolderOpen(cut.query)) { setCut(null); return }
    if (isInside(all, query.folder, cut.moving)) { say('A folder can’t go inside itself.', { bad: true }); return }
    pasteFrom(cut)
    setCut(null)
  }
  const pasteFrom = (from: NonNullable<typeof cut>) => {
    void act('move', from.selection, { toFolderId: query.folder, name: path[path.length - 1]?.name ?? home }, from.query)
  }
  const share = (sel: Selection) => {
    const one = picked.count === 1 && !sel.all ? [...sel.keys][0] : null
    setDialog({ kind: 'share', target: targetOf(sel, query), what, link: one && linkTo(one) })
  }
  /** Sharing with families is its own window, apart from sharing with staff. */
  const openFamilies = (folderId: string) => { const folder = all.find((f) => f.folderId === folderId); if (folder) setDialog({ kind: 'families', folder }) }
  const linkTo = (key: MediaKey) => `${window.location.origin}${mediaLinkPath(isFolderKey(key) ? { folder: idOf(key) } : { file: idOf(key) })}`
  const copyLink = async (link: string, quiet = false): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(link)
      if (!quiet) say('Link copied. It opens for staff who have access.')
      return true
    } catch {
      say(`The link couldn’t be copied. It is ${link}`, { bad: true })
      return false
    }
  }
  const hide = (sel: Selection) => {
    setSelection(NOTHING)
    void actions.hide(sel)
  }
  const askErase = (sel: Selection) => setDialog({ kind: 'erase', selection: sel, files: picked.files, folders: picked.folders })
  const askEmpty = async () => {
    try {
      const { files, folders: inside, asOf } = await countMediaPlace(query)
      setDialog({ kind: 'empty', files, folders: inside, asOf })
    } catch (err) {
      say(messageOf(err, 'The trash couldn’t be counted. Try again.'), { bad: true })
    }
  }
  const rename = (key: MediaKey, name: string | null) => {
    setRenaming(null)
    focusSoon.current = key
    if (!name) return
    if (isFolderKey(key)) {
      const folder = all.find((f) => f.folderId === idOf(key))
      if (folder) void actions.renameFolder(folder, name)
    } else if (itemAt(key)) void actions.change(itemAt(key), { name })
  }

  // ─── The menus ───
  const menuItems = (sel: Selection, one: MediaKey | null): MenuItem[][] => {
    if (inTrash) {
      return [[
        { key: 'restore', label: 'Restore', icon: ArrowUturnLeftIcon, onSelect: () => restore(sel) },
        { key: 'erase', label: 'Erase for good', icon: TrashIcon, danger: true, shortcut: 'Delete', off: lockedOut, onSelect: () => askErase(sel) },
      ]]
    }
    const item = one && !isFolderKey(one) ? itemAt(one) : undefined
    return [
      [
        ...(one ? [{ key: 'open', label: 'Open', icon: isFolderKey(one) ? FolderOpenIcon : EyeIcon, shortcut: 'Enter', onSelect: () => openKey(one) }] : []),
        { key: 'download', label: 'Download', icon: ArrowDownTrayIcon, onSelect: () => void download(sel) },
        { key: 'share', label: 'Share', icon: UserPlusIcon, off: notMineToShare, onSelect: () => share(sel) },
        ...(status.families && one && isFolderKey(one) ? [{ key: 'families', label: all.find((f) => f.folderId === idOf(one))?.families?.own ? 'Families can see this…' : 'Share with families', icon: HeartIcon, onSelect: () => openFamilies(idOf(one)) }] : []),
        ...(one ? [{ key: 'link', label: 'Copy link', icon: LinkIcon, onSelect: () => void copyLink(linkTo(one)) }] : []),
        ...(query.view === 'shared' ? [{ key: 'hide', label: 'Remove from my list', icon: EyeSlashIcon, onSelect: () => hide(sel) }] : []),
      ],
      [
        ...(one ? [{ key: 'rename', label: 'Rename', icon: PencilSquareIcon, shortcut: 'F2', off: lockedOut, onSelect: () => setRenaming(one) }] : []),
        { key: 'move', label: 'Move to…', icon: FolderArrowDownIcon, off: lockedOut, onSelect: () => setDialog({ kind: 'move', selection: sel }) },
        ...(addable ? [{ key: 'group', label: 'New folder with selection', icon: FolderPlusIcon, off: lockedOut, onSelect: () => setDialog({ kind: 'newFolder', selection: sel }) }] : []),
        { key: 'cut', label: 'Cut', icon: ScissorsIcon, shortcut: ctrl('X'), off: lockedOut, onSelect: cutNow },
        ...(picked.files > 0 ? [{ key: 'pin', label: picked.allPinned ? 'Unpin' : 'Pin', icon: picked.allPinned ? BookmarkSlashIcon : BookmarkIcon, off: lockedOut, onSelect: () => pin(sel) }] : []),
        ...(item && !folderOpen && (item.folderId || item.mine || status.canManage) ? [{ key: 'show', label: 'Show in folder', icon: FolderOpenIcon, onSelect: () => router.push(`/media-library?${new URLSearchParams({ folder: item.folderId ?? TOP, show: item.itemId })}`) }] : []),
        ...(status.families && !selection.all && pickedCards.length === 0 && pickedItems.some((i) => i.families && i.families !== 'shown') ? [{ key: 'famShow', label: 'Show to families', icon: HeartIcon, onSelect: () => void actions.setFamilies(pickedItems.filter((i) => i.families && i.families !== 'shown'), 'shown') }] : []),
        ...(status.families && !selection.all && pickedCards.length === 0 && pickedItems.some((i) => i.families && i.families !== 'hidden') ? [{ key: 'famHide', label: 'Hide from families', icon: EyeSlashIcon, onSelect: () => void actions.setFamilies(pickedItems.filter((i) => i.families && i.families !== 'hidden'), 'hidden') }] : []),
        { key: 'details', label: 'Details', icon: InformationCircleIcon, onSelect: () => (item && screen.width < 1280 ? setDialog({ kind: 'details', item }) : setLook({ details: true })) },
      ],
      [{ key: 'trash', label: 'Delete', icon: TrashIcon, danger: true, shortcut: 'Delete', off: lockedOut, onSelect: () => trash(sel) }],
    ]
  }
  const emptyItems = (): MenuItem[][] => [
    ...(inTrash ? [] : [[
      { key: 'folder', label: 'New folder', icon: FolderPlusIcon, off: whyNot, onSelect: () => setDialog({ kind: 'newFolder', selection: null }) },
      { key: 'files', label: 'Upload files', icon: DocumentArrowUpIcon, off: mayAdd ? null : whyNot ?? 'The library is full', onSelect: () => filePicker.current?.click() },
      ...(folderUpload ? [{ key: 'folderUp', label: 'Upload folder', icon: ArrowUpTrayIcon, off: mayAdd ? null : whyNot ?? 'The library is full', onSelect: () => folderPicker.current?.click() }] : []),
      ...(cut ? [{ key: 'paste', label: `Paste ${cut.what}`, icon: ClipboardIcon, shortcut: ctrl('V'), onSelect: paste }] : []),
    ]]),
    [
      { key: 'all', label: 'Select all', icon: CheckCircleIcon, shortcut: ctrl('A'), off: total ? null : 'Nothing here', onSelect: () => void everything() },
      ...(inTrash && status.canManage && total ? [{ key: 'empty', label: 'Empty trash', icon: TrashIcon, danger: true, onSelect: () => void askEmpty() }] : []),
      { key: 'keys', label: 'Keyboard shortcuts', icon: CommandLineIcon, shortcut: ctrl('/'), onSelect: () => setDialog({ kind: 'shortcuts' }) },
    ],
  ]
  // A menu is about what is selected, which may only just have been: it is put together on the next render.
  const [asked, setAsked] = useState<{ x: number; y: number; key: MediaKey | null } | null>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- does nothing unless one was just asked for
  useEffect(() => {
    if (!asked) return
    setAsked(null)
    if (asked.key === null) setMenu({ x: asked.x, y: asked.y, label: path[path.length - 1]?.name ?? VIEWS.find((v) => v.value === query.view)?.label ?? home, groups: emptyItems() })
    else {
      const one = picked.count === 1 ? asked.key : null
      setMenu({ x: asked.x, y: asked.y, label: one ? cards[indexOf.get(one) ?? -1]?.name ?? itemAt(one)?.name ?? '' : `${picked.count.toLocaleString('en-CA')} selected`, groups: menuItems(selection, one) })
    }
  })
  const askMenu = (key: MediaKey | null, x: number, y: number) => {
    if (key !== null && !isSelected(selection, key)) setSelection(selectOnly(key))
    if (key !== null) setCurrentKey(key)
    setAsked({ x, y, key })
  }

  // ─── The mouse and the finger ───
  const [held, setHeld] = useState<{ count: number; items: MediaItem[] } | null>(null)
  const heldNow = useRef<{ selection: Selection; folders: ReadonlySet<string> } | null>(null)
  const base = useRef<Selection>(NOTHING)
  const pointer = usePointer(layout, {
    onTouched: (cells, phase, add) => {
      if (phase === 'start') {
        base.current = add ? selection : NOTHING
        if (!add) setSelection(NOTHING)
        return
      }
      const keys = cells.map((i) => order[i]).filter(Boolean)
      setSelection(selectTouched(base.current, keys))
      if (keys.length) setCurrentKey(keys[keys.length - 1])
    },
    onTouchedCancel: () => setSelection(base.current),
    onDragStart: (key) => {
      if (inTrash || renaming || !indexOf.has(key)) return false
      const sel = isSelected(selection, key) ? selection : selectOnly(key)
      if (sel !== selection) setSelection(sel)
      heldNow.current = { selection: sel, folders: new Set(cards.filter((c) => isSelected(sel, folderKey(c.folderId))).map((c) => c.folderId)) }
      const first = itemAt(key)
      setHeld({ count: selectedCount(sel), items: [...(first ? [first] : []), ...items.filter((i) => i !== first && isSelected(sel, itemKey(i.itemId))).slice(0, 2)].slice(0, 3) })
      return true
    },
    canDrop: (drop) => {
      const to = idOfDrop(drop)
      return heldNow.current !== null && mayAddTo(all, to, status) && !isInside(all, to, heldNow.current.folders) && !(folderOpen && to === query.folder)
    },
    onDrop: (drop) => {
      const from = heldNow.current?.selection
      if (!from) return
      if (selection.all === null && lockedOut) { say(`${lockedOut}, so you can’t move it.`, { bad: true }); return }
      move(from, idOfDrop(drop))
    },
    onDragEnd: () => { heldNow.current = null; setHeld(null) },
    onHoverOpen: (id) => setOpenFolders((was) => new Set([...was, id])),
  })
  const { grid, readClick, reveal, touching } = pointer

  const renameSoon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Anything done in between means something else was wanted.
  useEffect(() => {
    const stop = () => clearTimeout(renameSoon.current)
    const events = ['pointerdown', 'keydown', 'wheel'] as const
    for (const name of events) window.addEventListener(name, stop, { capture: true, passive: true })
    return () => { stop(); for (const name of events) window.removeEventListener(name, stop, { capture: true }) }
  }, [])

  const onClick = (e: MouseEvent<HTMLElement>) => {
    const by = readClick(e)
    const target = e.target as HTMLElement
    if (!by || target.closest('input, [data-still]')) return
    const act_ = target.closest<HTMLElement>('[data-act]')
    const key = target.closest<HTMLElement>('[data-key]')?.dataset.key
    if (act_?.dataset.act === 'day') { void pickDay(act_.dataset.day!); return }
    if (!key) {
      if (selecting && by === 'mouse' && !target.closest('button, a')) setSelection(NOTHING)
      return
    }
    if (act_?.dataset.act === 'menu') {
      const box = act_.getBoundingClientRect()
      askMenu(key, box.left, box.bottom + 4)
      return
    }
    setCurrentKey(key)
    const tick = act_?.dataset.act === 'tick' || e.detail === 0
    if (e.shiftKey) setSelection(selectRange(selection, order, key, tick || e.ctrlKey || e.metaKey))
    else if (tick || e.ctrlKey || e.metaKey || (by === 'touch' && selecting)) setSelection(toggle(selection, key))
    else if (by === 'touch') openKey(key)
    else {
      // A click on the name of what was already selected renames it, unless a second click makes it "open".
      if (target.closest('[data-name]') && e.detail === 1 && picked.count === 1 && !selection.all && isSelected(selection, key) && !inTrash && !lockedOut) {
        renameSoon.current = setTimeout(() => setRenaming(key), RENAME_MS)
      }
      setSelection(selectOnly(key))
    }
  }
  const onDoubleClick = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    const key = target.closest<HTMLElement>('[data-key]')?.dataset.key
    if (key && !touching() && !target.closest('button, input, [data-still]') && !e.ctrlKey && !e.metaKey && !e.shiftKey) openKey(key)
  }
  const onContextMenu = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    if (target.closest('input, [data-still]')) return
    e.preventDefault()
    // A finger's long press selects; the three dots are its menu.
    if (touching()) return
    const cell = target.closest<HTMLElement>('[data-key]')
    // From the keyboard it comes without a place.
    const box = e.clientX || e.clientY ? null : (cell ?? target).getBoundingClientRect()
    askMenu(cell?.dataset.key ?? null, box ? box.left + 24 : e.clientX, box ? box.top + 24 : e.clientY)
  }

  // ─── The keyboard ───
  const searchBox = useRef<HTMLInputElement>(null)
  const focusSoon = useRef<MediaKey | null>(null)
  useLayoutEffect(() => {
    if (!focusSoon.current) return
    const el = grid.current?.querySelector<HTMLElement>(`[data-key="${focusSoon.current}"]`)
    if (el) { focusSoon.current = null; el.focus({ preventScroll: true }) }
  })
  const pasteTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const onKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement
    if (e.defaultPrevented || e.isComposing || dialog || menu || document.querySelector('[role="dialog"][aria-modal="true"]')) return
    if (target.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]')) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    const inGrid = target === document.body || Boolean(target.closest?.('[data-surface]') && !target.closest('button, a'))
    const did = () => e.preventDefault()

    if (mod && !e.altKey) {
      if (key === 'a' && !e.shiftKey) { did(); void everything() }
      else if (key === 'z' && !e.shiftKey) { did(); void undo() }
      else if (key === 'x' && selecting) { did(); cutNow() }
      else if (key === 'v' && !e.shiftKey) {
        // The paste event says whether there is a picture; not every browser sends one here.
        clearTimeout(pasteTimer.current)
        if (cut) pasteTimer.current = setTimeout(paste, 120)
      } else if (e.key === '/' || e.code === 'Slash') { did(); setDialog({ kind: 'shortcuts' }) }
      else if (e.key === 'Backspace' && selecting) { did(); if (inTrash) askErase(selection); else if (!lockedOut) trash(selection) }
    }
    if (e.key === ' ' && e.ctrlKey && inGrid && order[current]) { did(); setSelection(toggle(selection, order[current])); return }
    if (mod || e.altKey) return

    if (e.key === '/') { did(); searchBox.current?.focus() }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && selecting) {
      did()
      if (lockedOut) say(`${lockedOut}, so you can’t delete it.`, { bad: true })
      else if (inTrash) askErase(selection)
      else trash(selection)
    } else if (e.key === 'F2' && !inTrash) {
      const one = picked.count === 1 && !selection.all ? [...selection.keys][0] : null
      if (!one) return
      did()
      if (lockedOut) say(`${lockedOut}, so you can’t rename it.`, { bad: true })
      else setRenaming(one)
    } else if (e.key === 'Escape') {
      if (selecting) { did(); setSelection(NOTHING) } else if (cut) { did(); setCut(null) }
    } else if (inGrid && e.key === 'F10' && e.shiftKey && order[current]) {
      did()
      const box = grid.current?.querySelector(`[data-key="${order[current]}"]`)?.getBoundingClientRect()
      if (box) askMenu(order[current], box.left + 24, box.top + 24)
    } else if (inGrid && (e.key === 'Enter' || e.key === ' ')) {
      const one = target === document.body && picked.count !== 1 ? null : order[current]
      if (one) { did(); openKey(one) }
    } else if (inGrid && (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') && order.length) {
      did()
      const to = Math.min(order.length - 1, currentKey === null && !selecting ? 0
        : e.key === 'Home' ? 0 : e.key === 'End' ? order.length - 1
        : step(layout, current, (listView && e.key === 'ArrowLeft' ? 'ArrowUp' : listView && e.key === 'ArrowRight' ? 'ArrowDown' : e.key) as Arrow, total))
      const next_ = order[to]
      setSelection(e.shiftKey ? selectRange(selection.anchor ? selection : selectOnly(order[current]), order, next_) : selectOnly(next_))
      setCurrentKey(next_)
      focusSoon.current = next_
      reveal(to)
    }
  }
  const onPaste = (e: ClipboardEvent) => {
    if (e.defaultPrevented || dialog || (e.target as HTMLElement).closest?.('input, textarea, [contenteditable="true"], [role="dialog"]') || document.querySelector('[role="dialog"][aria-modal="true"]')) return
    clearTimeout(pasteTimer.current)
    const files = inTrash ? [] : readPasted(e.clipboardData)
    if (files.length) { e.preventDefault(); addHere([{ path: [], files }]) } else if (cut) paste()
  }
  const keys = useRef({ onKey, onPaste })
  useEffect(() => { keys.current = { onKey, onPaste } })
  useEffect(() => {
    const down = (e: KeyboardEvent) => keys.current.onKey(e)
    const pasted = (e: ClipboardEvent) => keys.current.onPaste(e)
    document.addEventListener('keydown', down)
    document.addEventListener('paste', pasted)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('paste', pasted)
    }
  }, [])

  // "Show in folder": loads as far as the file, and selects it.
  const show = get('show')
  const opening = get('open') === '1' // a copied link to a file
  const { loadUntil, now } = list
  const showing = useRef<string | null>(null)
  const revealNow = useRef<(key: MediaKey) => void>(() => {})
  const openNow = useRef<(key: MediaKey) => void>(() => {})
  useEffect(() => {
    openNow.current = openKey
    revealNow.current = (key) => { const i = indexOf.get(key); if (i !== undefined) reveal(i, true) }
  })
  useEffect(() => {
    if (!show || list.loading || showing.current === `${placeKey}${show}`) return
    showing.current = `${placeKey}${show}`
    void loadUntil((have) => have.some((i) => i.itemId === show)).then((found) => {
      if (placeNow.current !== placeKey) return
      setParams({ show: null, open: null })
      showing.current = null
      if (!found || !now().items.some((i) => i.itemId === show)) { sayRef.current('That file isn’t in this folder any more.'); return }
      setSelection(selectOnly(itemKey(show)))
      setCurrentKey(itemKey(show))
      if (opening) openNow.current(itemKey(show))
      requestAnimationFrame(() => requestAnimationFrame(() => revealNow.current(itemKey(show))))
    })
  }, [show, opening, list.loading, loadUntil, now, placeKey, setParams])

  // ─── On a phone, the bar at the bottom ───
  const phone = screen.width < 640
  const bottomBar = phone && selecting
  const muley = useCornerStore((s) => s.muley)
  useEffect(() => {
    useCornerStore.getState().setBar(bottomBar ? 72 : 0)
    return () => useCornerStore.getState().setBar(0)
  }, [bottomBar])
  const barAt = cornerPlace({ screen, pageLeft: 0, side: 'left', width: screen.width, height: 64, above: 0, muley })

  const subject: Subject = picked.count > 1 || selection.all
    ? { kind: 'many', files: picked.files, folders: picked.folders, bytes: picked.bytes, photos: pickedItems.filter((i) => i.thumbUrl) }
    : pickedItems[0] ? { kind: 'file', item: pickedItems[0], where: placeOf(all, pickedItems[0], status) }
    : pickedFolders[0] ? { kind: 'folder', name: pickedFolders[0].name, by: pickedFolders[0].createdBy.name, where: placeOf(all, { folderId: pickedFolders[0].parentId, mine: pickedFolders[0].mine }, status), summary: folderSummary, shared: pickedFolders[0].shared, sharedBy: pickedFolders[0].sharedBy, sharedAt: pickedFolders[0].sharedAt, families: pickedFolders[0].families }
    : { kind: 'none', name: path[path.length - 1]?.name ?? 'Details' }
  const onRename = useRef(rename)
  useEffect(() => { onRename.current = rename })
  const renameCell = useCallback((key: MediaKey, name: string | null) => onRename.current(key, name), [])

  const filtering = Boolean(query.q || query.type || query.by)
  const sortable = !inTrash && query.view !== 'recent' && query.view !== 'shared'
  const sortBy = (sort: MediaSort) => setParams({ sort, dir: query.sort === sort ? (query.dir === 'asc' ? 'desc' : 'asc') : null })
  const heading = (label: string, sort: MediaSort | null, key: string) => (
    <span key={key} role="columnheader" aria-sort={sort && query.sort === sort ? (query.dir === 'asc' ? 'ascending' : 'descending') : undefined} className="min-w-0">
      {sort && sortable
        ? <button type="button" onClick={() => sortBy(sort)} className="inline-flex h-9 max-w-full cursor-pointer items-center gap-1 rounded-md text-xs font-semibold text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
            <span className="truncate">{label}</span>{query.sort === sort && (query.dir === 'asc' ? <ArrowUpIcon className="h-3 w-3" aria-hidden="true" /> : <ArrowDownIcon className="h-3 w-3" aria-hidden="true" />)}
          </button>
        : <span className="text-xs font-semibold text-slate-600">{label}</span>}
    </span>
  )
  const COLUMN: Record<Column, [string, MediaSort | null]> = { taken: ['Date taken', 'taken'], added: ['Date added', 'added'], size: ['Size', 'size'], person: ['Added by', 'person'], sharedBy: ['Shared by', null], deleted: ['Deleted', null] }
  const crumb = (label: string, last: boolean, onGo: () => void, drop?: string): ReactNode => (last
    ? here && canChange(here, status)
      ? naming === here.folderId
        ? <CrumbBox name={label} onRename={(name) => { setNaming(null); if (name) void actions.renameFolder(here, name) }} />
        : <button type="button" aria-current="page" aria-label={`${label}. Rename this folder`} title={`Rename ${label}`} onClick={() => setNaming(here.folderId)} className="max-w-[16rem] cursor-text truncate rounded-lg border border-transparent px-2 py-1.5 font-semibold text-slate-900 hover:border-slate-300 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">{label}</button>
      : <span aria-current="page" className="max-w-[16rem] truncate px-2 py-1.5 font-semibold text-slate-900">{label}</span>
    : <button type="button" onClick={onGo} data-drop={drop} className="max-w-[12rem] cursor-pointer truncate rounded-lg border border-transparent px-2 py-1.5 font-medium text-slate-700 hover:bg-white hover:text-cyan-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 data-[over=true]:border-cyan-500 data-[over=true]:bg-cyan-50 data-[over=true]:ring-1 data-[over=true]:ring-cyan-500">{label}</button>)
  const actionButtons = (compact: boolean) => {
    const item = (key: string, label: string, icon: ReactNode, onPress: () => void, off: string | null = null, danger = false) => (
      <button key={key} type="button" disabled={Boolean(off)} title={off ?? label} aria-label={label} onClick={onPress} className={compact
        ? `flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:opacity-40 ${danger ? 'text-rose-700' : 'text-slate-700'}`
        : `${BAR_BUTTON} ${danger ? 'text-rose-700' : ''}`}>
        {icon}{(compact || width >= 720) && <span>{label}</span>}
      </button>
    )
    if (inTrash) {
      return [
        item('restore', 'Restore', <ArrowUturnLeftIcon className="h-5 w-5" />, () => restore(selection)),
        item('erase', 'Erase', <TrashIcon className="h-5 w-5" />, () => askErase(selection), lockedOut, true),
      ]
    }
    return [
      item('share', 'Share', <UserPlusIcon className="h-5 w-5" />, () => share(selection), notMineToShare),
      item('move', 'Move', <FolderArrowDownIcon className="h-5 w-5" />, () => setDialog({ kind: 'move', selection }), lockedOut),
      item('download', 'Download', <ArrowDownTrayIcon className="h-5 w-5" />, () => void download(selection)),
      ...(picked.files > 0 ? [item('pin', picked.allPinned ? 'Unpin' : 'Pin', picked.allPinned ? <BookmarkSlashIcon className="h-5 w-5" /> : <BookmarkIcon className="h-5 w-5" />, () => pin(selection), lockedOut)] : []),
      item('delete', 'Delete', <TrashIcon className="h-5 w-5" />, () => trash(selection), lockedOut, true),
    ]
  }

  return (
    <>
      <PageHeader title="Media Library" meta={status.canOwn && <StorageBar status={status} />} />
      <div className={`${PAGE_GUTTER} pb-28 pt-1`}>
      <p className={PAGE_LEAD}>
        {status.canManage ? 'You see everything in the library, whoever added it.'
          : status.canOwn ? 'You see what you add and what is shared with you. School admins can see everything here, including what you add.'
          : 'You see what is shared with you. School admins can see everything here, including what you add.'}
      </p>

      {storage.level !== 'ok' && status.canOwn && (
        <p role="status" className={`mb-4 rounded-xl border px-4 py-3 text-sm ${storage.level === 'full' ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
          {storage.level === 'full'
            ? 'The library is full, so nothing more can be added. Delete files and empty the trash to make room.'
            : `The library is ${storage.percent}% full. Deleting files and emptying the trash makes room.`}
        </p>
      )}

      <div className="flex items-start gap-6">
        <div data-scroll className="sticky top-[calc(var(--page-bar)+1rem)] hidden max-h-[calc(100dvh-7rem)] w-52 shrink-0 overflow-y-auto pb-4 lg:block">
          <FolderTree folders={all} status={status} query={query} open={openFolders} onToggle={toggleFolder} onGo={go} />
        </div>

        <div className="min-w-0 flex-1">
          {/* Narrower than a computer: the tree's places as a row. Folders are opened in the list. */}
          <nav aria-label="Places" className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 py-1 lg:hidden">
            {[...(status.canOwn ? [{ view: '', label: home, icon: FolderOpenIcon }] : []), { view: 'shared', label: SHARED_NAME, icon: UserGroupIcon }, ...PLACES].map(({ view, label, icon: Icon }) => (
              <button key={label} type="button" aria-current={query.view === view ? 'page' : undefined} onClick={() => (view ? go({ view }) : go({ folder: null }))}
                className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${query.view === view ? 'border-cyan-600 bg-cyan-50 text-cyan-900' : 'border-slate-200 bg-white text-slate-700'}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />{label}
              </button>
            ))}
          </nav>

          <div className="sticky top-page-bar z-30 -mx-2 mb-1 bg-white px-2 py-1.5">
            {/* While dragging out of a folder, the way back up is here to drop on. */}
            {selecting && !(held && (query.folder || !folderOpen)) ? (
              <div role="toolbar" aria-label="Selected" className="flex min-h-12 items-center gap-1 rounded-lg bg-accent-soft px-1.5">
                <button type="button" onClick={() => setSelection(NOTHING)} aria-label="Clear the selection" title="Clear (Esc)" className={BAR_BUTTON}><XMarkIcon className="h-5 w-5" /></button>
                <p role="status" className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900 sm:flex-none">
                  {picked.count.toLocaleString('en-CA')} selected<span className="font-normal text-slate-700">{picked.bytes !== null && ` · ${formatSize(picked.bytes)}`}</span>
                </p>
                {picked.count < total && <button type="button" onClick={() => void everything()} className={`${BAR_BUTTON} text-cyan-800`}>Select all</button>}
                <span className="hidden flex-1 sm:block" />
                <span className="hidden items-center sm:flex">{actionButtons(false)}</span>
                <button type="button" aria-haspopup="menu" aria-label="More" title="More" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAsked({ x: r.right - 256, y: r.bottom + 4, key: [...selection.keys][0] ?? order[0] }) }} className={BAR_BUTTON}><EllipsisHorizontalIcon className="h-5 w-5" /></button>
              </div>
            ) : (
              <div className="flex min-h-12 items-center gap-2">
                <nav aria-label="Folder" className="min-w-0 flex-1 overflow-x-auto">
                  <ol className="flex items-center gap-0.5 whitespace-nowrap text-sm">
                    <li className="flex">{!status.canOwn || comesFromSharing(path, status)
                      ? crumb(SHARED_NAME, query.view === 'shared', () => go({ view: 'shared' }))
                      : crumb(home, folderOpen && !query.folder, () => go({ folder: null }), TOP)}</li>
                    {(query.view === 'shared' && !status.canOwn ? [] : query.view || query.q ? [{ folderId: '', name: query.q ? 'Search in every folder' : VIEWS.find((v) => v.value === query.view)!.label }] : path).map((f, i, way) => (
                      <li key={f.folderId} className="flex min-w-0 items-center gap-0.5">
                        <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        {crumb(f.name, i === way.length - 1, () => go({ folder: f.folderId }), all.find((x) => x.folderId === f.folderId)?.canAdd ? f.folderId : undefined)}
                      </li>
                    ))}
                  </ol>
                </nav>
                {total > 0 && <Button type="button" variant="secondary" className="whitespace-nowrap max-sm:!px-3" onClick={() => void everything()}>Select all</Button>}
                {inTrash
                  ? status.canManage && total > 0 && <Button type="button" variant="danger" className="whitespace-nowrap" onClick={() => void askEmpty()}>Empty trash</Button>
                  : (addable || status.canOwn) && (
                    <MenuButton
                      label="New" trigger={<><PlusIcon className="h-4 w-4" />New</>}
                      triggerClassName="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2"
                      items={emptyItems()[0].filter((i) => i.key !== 'paste').map((i) => ({ key: i.key, label: i.label, icon: i.icon, onSelect: i.onSelect, disabled: Boolean(i.off), description: i.off ?? undefined }))}
                    />
                  )}
              </div>
            )}
          </div>
          <input ref={filePicker} type="file" multiple hidden accept={status.accept.join(',')} aria-label="Files to upload" onChange={(e) => { addHere([{ path: [], files: [...(e.target.files ?? [])] }]); e.target.value = '' }} />
          <input ref={folderPicker} type="file" hidden aria-label="Folder to upload" {...{ webkitdirectory: '' }} onChange={(e) => { addHere(readFolderInput([...(e.target.files ?? [])])); e.target.value = '' }} />

          {here?.families && !query.q && (
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-950">
              <HeartIcon className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <p className="min-w-0 flex-1"><span className="font-semibold">Families can see this</span>: {here.families.who}, as “{here.families.title}”.{here.families.waiting > 0 && ` ${reviewLine(here.families.waiting)}.`}</p>
              {status.families && album && <Button type="button" variant="secondary" onClick={() => openFamilies(album.folderId)}>{here.families.waiting > 0 ? 'Review' : 'Manage'}</Button>}
            </div>
          )}
          {inTrash ? (
            <p className="mb-4 text-sm text-slate-600">
              Deleted files stay here for {status.trashDays} days, then they are erased for good. Until then they count toward the storage limit.
              {!status.canManage && ' You see what you added or deleted.'}
            </p>
          ) : (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-[1_1_14rem]">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input ref={searchBox} type="search" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && !search) e.currentTarget.blur() }} placeholder="Search names, captions and folders" aria-label="Search the library" disabled={Boolean(query.view)} className={`${inputClass} bg-white pl-9`} />
              </div>
              <select aria-label="Type" value={query.type} onChange={(e) => setParams({ type: e.target.value })} className={`${selectClass} !w-auto flex-1 bg-white sm:flex-none`}>
                <option value="">All types</option>
                {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
              <select aria-label="Added by" value={query.by} onChange={(e) => setParams({ by: e.target.value })} className={`${selectClass} !w-auto max-w-44 flex-1 bg-white sm:flex-none`}>
                <option value="">Anyone</option>
                {people.map((p) => <option key={p.userId} value={p.userId ?? ''}>{p.name}</option>)}
              </select>
              {sortable && (
                <div className="flex flex-1 gap-1 sm:flex-none">
                  <select aria-label="Sort by" value={query.sort} onChange={(e) => setParams({ sort: e.target.value as MediaSort, dir: null })} className={`${selectClass} !w-auto flex-1 bg-white`}>
                    {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                  <button type="button" onClick={() => setParams({ dir: query.dir === 'asc' ? 'desc' : 'asc' })} aria-label={`Order: ${SORTS.find((s) => s.value === query.sort)![query.dir]}. Change it`} title={SORTS.find((s) => s.value === query.sort)![query.dir]} className={`${TOGGLE} shrink-0 border-slate-200 bg-white`}><ArrowsUpDownIcon className="h-4 w-4" /></button>
                </div>
              )}
              <div role="group" aria-label="View" className="flex gap-1">
                <button type="button" aria-pressed={!listView} aria-label="Grid" title="Grid" onClick={() => setLook({ view: 'grid' })} className={`${TOGGLE} ${listView ? 'border-slate-200 bg-white' : 'border-cyan-600 bg-cyan-50 text-cyan-900'}`}><Squares2X2Icon className="h-5 w-5" /></button>
                <button type="button" aria-pressed={listView} aria-label="List" title="List" onClick={() => setLook({ view: 'list' })} className={`${TOGGLE} ${listView ? 'border-cyan-600 bg-cyan-50 text-cyan-900' : 'border-slate-200 bg-white'}`}><ListBulletIcon className="h-5 w-5" /></button>
                {!listView && <button type="button" aria-pressed={look.large} aria-label="Large pictures" title="Large pictures" onClick={() => setLook({ large: !look.large })} className={`${TOGGLE} ${look.large ? 'border-cyan-600 bg-cyan-50 text-cyan-900' : 'border-slate-200 bg-white'}`}><PhotoIcon className="h-5 w-5" /></button>}
                <span className="hidden xl:block"><button type="button" aria-pressed={look.details} aria-label="Details panel" title="Details" onClick={() => setLook({ details: !look.details })} className={`${TOGGLE} ${look.details ? 'border-cyan-600 bg-cyan-50 text-cyan-900' : 'border-slate-200 bg-white'}`}><InformationCircleIcon className="h-5 w-5" /></button></span>
              </div>
            </div>
          )}

          {/* Presses on the space around the files belong to them too: a box can start there. */}
          <div
            data-surface onPointerDown={pointer.onPointerDown} onClick={onClick} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu} onDragStart={(e) => e.preventDefault()}
            className={`relative -mx-3 min-h-[55vh] select-none rounded-2xl px-3 pb-24 pt-1 [-webkit-touch-callout:none] ${dropping === 'page' && addable ? 'bg-cyan-50 outline-dashed outline-2 -outline-offset-2 outline-cyan-600' : ''}`}
          >
            {listView && total > 0 && !list.loading && (
              <div role="row" className="grid items-center gap-2 border-b border-slate-200 px-1" style={{ gridTemplateColumns: listColumns(columns) }}>
                <span /><span />{heading('Name', 'name', 'name')}{columns.map((c) => heading(...COLUMN[c], c))}<span />
              </div>
            )}
            <MediaGrid
              grid={grid} boxEl={pointer.boxEl} layout={layout} view={look.view} folders={cards} items={items} total={total} drops={!inTrash} selection={selection} selecting={selecting}
              cut={cut?.place === placeKey ? cut.selection : null} current={current} renaming={renaming} columns={columns} onRename={renameCell} onSeen={onSeen} onWidth={setWidth} hereShared={path[path.length - 1]?.shared ?? null}
            />
            {list.loading && <div className="flex justify-center py-16" role="status" aria-label="Loading files"><Spinner size="lg" /></div>}
            {list.error && (items.length === 0
              ? (
                <EmptyState icon={PhotoIcon} title={missing ? 'This folder isn’t here any more' : list.error} description={missing ? 'It was moved, deleted or is no longer shared with you.' : undefined} action={missing
                  ? <Button type="button" variant="secondary" onClick={() => go(status.canOwn ? { folder: null } : { view: 'shared' })}>Go to {status.canOwn ? home : SHARED_NAME}</Button>
                  : <Button type="button" variant="secondary" onClick={() => void list.reload()}>Try again</Button>} />
              )
              : <div className="sticky bottom-24 mx-auto w-fit"><Button type="button" variant="secondary" onClick={() => void loadMore()}>{list.error} Try again</Button></div>)}
            {!list.loading && !list.error && total === cards.length && (filtering
              ? cards.length === 0 && <EmptyState icon={MagnifyingGlassIcon} title="Nothing matches" description={query.q ? 'Try another word, or fewer filters.' : 'No files of this kind here.'} action={<Button type="button" variant="secondary" onClick={() => { setSearch(''); setParams({ q: null, type: null, by: null }) }}>Clear filters</Button>} />
              : inTrash ? cards.length === 0 && <EmptyState icon={TrashIcon} title="The trash is empty" />
              : query.view === 'recent' ? <EmptyState icon={PhotoIcon} title="Nothing added in the last 30 days" />
              : query.view === 'pinned' ? <EmptyState icon={BookmarkIcon} title="Nothing pinned" description="Pin the files people look for most, and they are all here." />
              : query.view === 'shared' ? cards.length === 0 && <EmptyState icon={UserGroupIcon} title="Nothing here" description="What other staff share with you shows here, the newest first." />
              : cards.length === 0 && !addable ? <EmptyState icon={PhotoIcon} title="Nothing here yet" />
              : cards.length === 0 && (
                <EmptyState
                  icon={PhotoIcon} className="rounded-2xl border-2 border-dashed border-slate-300 bg-white" title="Nothing here yet"
                  description="Drop photos, videos, PDFs, Office files or a whole folder on this page, or choose New. Photos and videos keep their full quality."
                />
              ))}
          </div>
        </div>

        {look.details && !inTrash && (
          <div className="sticky top-[calc(var(--page-bar)+1rem)] hidden max-h-[calc(100dvh-7rem)] w-72 shrink-0 overflow-y-auto xl:block">
            <DetailsPanel subject={subject} onEdit={subject.kind === 'file' && canEdit(subject.item) ? (item) => setDialog({ kind: 'details', item }) : null}
              onShare={selecting && !notMineToShare ? () => share(selection) : null} onClose={() => setLook({ details: false })} />
          </div>
        )}
      </div>

      {bottomBar && (
        <div role="toolbar" aria-label="What to do with the selection" style={{ left: barAt.left, width: barAt.width, bottom: barAt.bottom }} className="fixed z-[52] flex rounded-2xl border border-slate-200 bg-white p-1 shadow-xl">
          {actionButtons(true)}
        </div>
      )}
      {dropping && (
        <p className="pointer-events-none fixed inset-x-0 bottom-8 z-40 mx-auto w-fit max-w-[90vw] truncate rounded-full bg-cyan-800 px-5 py-2.5 text-sm font-semibold text-white shadow-xl">
          {dropping === 'folder' ? 'Drop to add to this folder' : addable ? `Drop to add to ${folderPathLabel(all, query.folder, home)}` : whyNot === 'Open a folder first' ? 'Drop on a folder at the left' : `${whyNot}`}
        </p>
      )}
      {held && createPortal(
        <div ref={pointer.ghost} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[70] will-change-transform">
          {(held.items.length ? held.items : [null]).map((item, i) => (
            <span key={i} style={{ left: i * 5, top: i * 5, zIndex: 3 - i }} className="absolute flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg border-2 border-white bg-slate-100 shadow-lg">
              {item ? <Picture item={item} small /> : <FolderOpenIcon className="h-7 w-7 text-cyan-700" />}
            </span>
          ))}
          <span className="absolute left-11 top-[-8px] z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-cyan-700 px-1.5 text-xs font-semibold text-white shadow">{held.count.toLocaleString('en-CA')}</span>
        </div>, document.body,
      )}
      {menu && <PointMenu menu={menu} onClose={closeMenu} />}
      <UndoMessage message={actions.message} onClose={actions.closeMessage} />
      {viewer}

      {dialog?.kind === 'newFolder' && (
        <FolderNameDialog
          where={folderPathLabel(all, query.folder, home)} detail={dialog.selection ? `${what} will move into it` : undefined} onClose={() => setDialog(null)}
          onSave={async (name) => {
            const sel = dialog.selection
            if (sel) {
              setSelection(NOTHING)
              void act('move', sel, { name, newFolder: { name, parentId: query.folder } })
              return
            }
            const folder = await createMediaFolder(name, query.folder)
            await loadFolders()
            setSelection(selectOnly(folderKey(folder.folderId)))
            setCurrentKey(folderKey(folder.folderId))
          }}
        />
      )}
      {dialog?.kind === 'details' && (
        <DetailsDialog
          key={dialog.item.itemId} item={dialog.item} where={placeOf(all, dialog.item, status)} editable={canEdit(dialog.item)} onClose={() => setDialog(null)}
          onShare={dialog.item.canShare ? () => setDialog({ kind: 'share', target: { itemIds: [dialog.item.itemId], folderIds: [] }, what: '1 file', link: linkTo(itemKey(dialog.item.itemId)) }) : null}
          onSave={(patch) => void actions.change(dialog.item, patch)}
          onMakePreview={dialog.item.kind === 'photo' && !dialog.item.hasPreview && canEdit(dialog.item) ? async () => {
            const item = await makePreview(dialog.item)
            if (item) edit((s) => replaceItem(s, item, query))
            else void list.refresh()
            refreshStatus()
          } : null}
          onRetryVideo={dialog.item.video?.state === 'failed' && canEdit(dialog.item) ? async () => {
            const item = await retryMediaVideo(dialog.item.itemId)
            edit((s) => replaceItem(s, item, query))
          } : null}
        />
      )}
      {dialog?.kind === 'move' && (
        <MoveDialog
          top={status.canOwn ? home : null}
          title={`Move ${what}`} folders={all} moving={new Set(pickedCards.map((c) => c.folderId))} from={folderOpen ? query.folder : undefined} onClose={() => setDialog(null)}
          onNewFolder={async (name, parentId) => { const folder = await createMediaFolder(name, parentId); await loadFolders(); return folder }}
          onMove={(to) => move(dialog.selection, to)}
        />
      )}
      {(dialog?.kind === 'erase' || dialog?.kind === 'empty') && (
        <ConfirmDialog
          title={dialog.kind === 'empty' ? 'Empty the trash?' : `Erase ${countOf(dialog)} for good?`} action={dialog.kind === 'empty' ? 'Empty trash' : 'Erase for good'} onClose={() => setDialog(null)}
          onConfirm={async () => {
            if (dialog.kind === 'erase') { setSelection(NOTHING); void act('erase', dialog.selection); return }
            const { files } = await emptyMediaTrash(dialog.asOf)
            say(`The trash is empty. ${countOf({ files, folders: 0 })} erased for good.`)
            await list.refresh()
            refreshStatus()
          }}
        >
          {countOf(dialog)}{dialog.folders > 0 ? ', with everything inside,' : ''} will be erased for good, for everyone{dialog.kind === 'empty' ? ', whoever added them' : ''}. This can’t be undone.
        </ConfirmDialog>
      )}
      {dialog?.kind === 'share' && (
        <ShareDialog
          target={dialog.target} what={dialog.what} onCopy={dialog.link ? () => copyLink(dialog.link!, true) : null} onClose={() => setDialog(null)}
          onChanged={() => { void list.refresh(); void loadFolders() }}
        />
      )}
      {dialog?.kind === 'families' && (
        <FamiliesDialog key={dialog.folder.folderId} folder={dialog.folder} onClose={() => setDialog(null)} onChanged={() => { void list.refresh(); void loadFolders() }} />
      )}
      {actions.asking && <AudienceDialog {...actions.asking} onConfirm={actions.asking.go} onClose={actions.stopAsking} />}
      {dialog?.kind === 'bigUpload' && <BigUploadDialog check={dialog.check} onStart={() => void upload(dialog.groups, dialog.to, true)} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'shortcuts' && <ShortcutsDialog onClose={() => setDialog(null)} />}
      </div>
    </>
  )
}

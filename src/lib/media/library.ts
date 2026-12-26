// src/lib/media/library.ts
// The Media Library's rules that need no screen: folders, day headings, what
// may be added, names and sizes. Pure; the server checks everything again.

import type { MediaFolder, MediaItem, MediaKind, MediaLibraryStatus, MediaQuery, MediaSort, MediaView } from '@/services/types/mediaLibrary'

export const CAPTION_MAX = 500
/** The top level in the address bar: a bare address would bring back the last folder. */
export const TOP = 'top'

export const SORTS: { value: MediaSort; label: string; asc: string; desc: string }[] = [
  { value: 'taken', label: 'Date taken', asc: 'Oldest first', desc: 'Newest first' },
  { value: 'added', label: 'Date added', asc: 'Oldest first', desc: 'Newest first' },
  { value: 'name', label: 'Name', asc: 'A to Z', desc: 'Z to A' },
  { value: 'size', label: 'Size', asc: 'Smallest first', desc: 'Largest first' },
  { value: 'person', label: 'Added by', asc: 'A to Z', desc: 'Z to A' },
]
export const VIEWS: { value: Exclude<MediaView, ''>; label: string }[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'pinned', label: 'Pinned' },
  { value: 'shared', label: 'Shared with me' },
  { value: 'trash', label: 'Trash' },
]
export const KINDS: { value: MediaKind; label: string }[] = [
  { value: 'photo', label: 'Photos' },
  { value: 'pdf', label: 'PDFs' },
  { value: 'document', label: 'Office files' },
]

/**
 * What the page's filters ask for. Anything unknown falls back. Someone with
 * no files of their own has no top level: Shared with me stands there.
 */
export function readMediaQuery(get: (key: string) => string, canOwn = true): MediaQuery {
  const asked = VIEWS.find((v) => v.value === get('view'))?.value ?? ''
  const view = !canOwn && !asked && !get('q').trim() && (!get('folder') || get('folder') === TOP) ? 'shared' : asked
  const sort = view === 'recent' ? 'added' : view === 'shared' ? 'shared' : (SORTS.find((s) => s.value === get('sort'))?.value ?? 'taken')
  const dir = get('dir')
  const folder = get('folder')
  return {
    view,
    folder: !view && folder && folder !== TOP ? folder : null,
    q: view ? '' : get('q').trim(),
    type: view === 'trash' ? '' : (KINDS.find((k) => k.value === get('type'))?.value ?? ''),
    by: view === 'trash' ? '' : get('by'),
    sort,
    dir: view === 'recent' || view === 'shared' ? 'desc' : dir === 'asc' || dir === 'desc' ? dir : sort === 'name' || sort === 'person' ? 'asc' : 'desc',
  }
}

/** The open folder itself: not a search, not Recent, Pinned or the trash. Files are added here, and only here pinned ones lead. */
export const isFolderOpen = (query: Pick<MediaQuery, 'view' | 'q'>): boolean => !query.view && !query.q

// ─── Folders ───

export const childFolders = (folders: MediaFolder[], parentId: string | null): MediaFolder[] => folders.filter((f) => f.parentId === parentId)

/** From the top down to the folder itself. Empty at the top level. */
export function folderPath(folders: MediaFolder[], folderId: string | null): MediaFolder[] {
  const byId = new Map(folders.map((f) => [f.folderId, f]))
  const path: MediaFolder[] = []
  let at = folderId ? byId.get(folderId) : undefined
  while (at && !path.includes(at)) {
    path.unshift(at)
    at = at.parentId ? byId.get(at.parentId) : undefined
  }
  return path
}

/** The top level's name: everything for someone who manages the library, their own for everyone else. */
export const homeName = (status: Pick<MediaLibraryStatus, 'canManage'>): string => (status.canManage ? 'All files' : 'My files')
export const SHARED_NAME = 'Shared with me'

/** Folders at the top level: everyone's for someone who manages the library, else their own. */
export const topFolders = (folders: MediaFolder[], status: Pick<MediaLibraryStatus, 'canManage'>): MediaFolder[] =>
  folders.filter((f) => f.parentId === null && (status.canManage || f.mine))
/** Folders on their Shared with me, the last shared first. */
export const sharedFolders = (folders: MediaFolder[]): MediaFolder[] =>
  folders.filter((f) => f.sharedAt !== null).sort((a, b) => (a.sharedAt! < b.sharedAt! ? 1 : a.sharedAt === b.sharedAt ? 0 : -1))
/** Whether the way to a folder starts in Shared with me rather than at their own top level. */
export const comesFromSharing = (path: MediaFolder[], status: Pick<MediaLibraryStatus, 'canManage'>): boolean =>
  !status.canManage && path.length > 0 && !path[0].mine

export const folderPathLabel = (folders: MediaFolder[], folderId: string | null, top = 'All files'): string =>
  folderPath(folders, folderId).map((f) => f.name).join(' / ') || top
/** Where a file is, for its details. */
export const placeOf = (folders: MediaFolder[], item: Pick<MediaItem, 'folderId' | 'mine'>, status: Pick<MediaLibraryStatus, 'canManage'>): string =>
  folderPathLabel(folders, item.folderId, status.canManage || item.mine ? homeName(status) : SHARED_NAME)

/** Whether files can be added to a place, and folders made in it. */
export const mayAddTo = (folders: MediaFolder[], folderId: string | null, status: Pick<MediaLibraryStatus, 'canOwn'>): boolean =>
  (folderId === null ? status.canOwn : folders.some((f) => f.folderId === folderId && f.canAdd))
/** The people a place lets in, as a key to compare: '' is nobody else. */
export const audienceOf = (folders: MediaFolder[], folderId: string | null): string => folders.find((f) => f.folderId === folderId)?.audience ?? ''

export interface FolderRow { folder: MediaFolder; depth: number }
/** Whether `folderId` is one of `movingIds` or inside one: nothing may be dropped there. */
export function isInside(folders: MediaFolder[], folderId: string | null, movingIds: ReadonlySet<string>): boolean {
  return folderPath(folders, folderId).some((f) => movingIds.has(f.folderId))
}
/** Every folder as an indented list, to pick where something goes; only one with `canAdd` takes it. A folder can't go inside itself. */
export function moveTargets(folders: MediaFolder[], moving: ReadonlySet<string> = new Set()): FolderRow[] {
  const rows: FolderRow[] = []
  const walk = (parentId: string | null, depth: number) => {
    for (const folder of childFolders(folders, parentId)) {
      if (moving.has(folder.folderId)) continue
      rows.push({ folder, depth })
      walk(folder.folderId, depth + 1)
    }
  }
  walk(null, 0)
  return rows
}

// ─── Files ───

/** The server says which (`canEdit`); a folder in the trash is its maker's or a manager's to erase. */
export const canChange = (thing: { mine: boolean; canEdit?: boolean }, status: Pick<MediaLibraryStatus, 'canManage'> | null): boolean =>
  thing.canEdit ?? (thing.mine || Boolean(status?.canManage))

export const dayLabel = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

const time = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`
}

/** "Taken December 5, 2026, 9:30 a.m.", or "Added …" for a file that doesn't say. */
export function dateLine(item: Pick<MediaItem, 'takenAt' | 'addedDay'>): string {
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })
  if (!item.takenAt) return `Added ${day(item.addedDay)}`
  const [date, clock] = item.takenAt.split('T')
  // Midnight exactly is a date typed without a time.
  return `Taken ${day(date)}${clock === '00:00:00' ? '' : `, ${time(clock)}`}`
}

export const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1 }
  return `${value >= 100 || unit === 0 ? Math.max(1, Math.round(value)) : Math.round(value * 10) / 10} ${units[unit]}`
}

const extensionOf = (name: string): string => /\.[a-z0-9]+$/i.exec(name)?.[0].toLowerCase() ?? ''
export const stemOf = (name: string): string => name.slice(0, name.length - extensionOf(name).length) || name

/** Why a picked file can't be added, or null. */
export function pickProblem(file: { name: string; size: number; type?: string | null }, rules: Pick<MediaLibraryStatus, 'accept' | 'maxFileBytes'>): string | null {
  const ext = extensionOf(file.name)
  // A phone's photo can come without an ending; the server names it from its type.
  if (ext ? !rules.accept.includes(ext) : !/^(image\/|application\/pdf)/.test(file.type ?? '')) {
    return /^video\//.test(file.type ?? '') || ['.mov', '.mp4', '.m4v', '.avi'].includes(ext)
      ? 'Videos can’t be added yet.'
      : 'This kind of file can’t be added. Use photos, PDFs or Office files.'
  }
  if (file.size === 0) return 'This file is empty.'
  if (file.size > rules.maxFileBytes) return `This file is ${formatSize(file.size)}. The largest is ${formatSize(rules.maxFileBytes)}.`
  return null
}

const PHOTO = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.heif']
export const isPhotoFile = (file: { name: string; type?: string | null }): boolean => {
  const ext = extensionOf(file.name)
  return ext ? PHOTO.includes(ext) : /^image\//.test(file.type ?? '')
}

/** What makes two files the same one: name, size and the date taken. */
export const sameFileKey = (f: { name: string; size: number; takenAt: string | null }) => `${f.name.toLowerCase()}|${f.size}|${f.takenAt ?? ''}`

// ─── Storage ───

export interface StorageState { percent: number; level: 'ok' | 'warn' | 'full'; label: string }
export function storageState(status: Pick<MediaLibraryStatus, 'usedBytes' | 'limitBytes'>): StorageState {
  const part = status.limitBytes > 0 ? status.usedBytes / status.limitBytes : 1
  return {
    percent: Math.min(100, Math.round(part * 100)),
    level: part >= 1 ? 'full' : part >= 0.8 ? 'warn' : 'ok',
    label: `${formatSize(status.usedBytes)} of ${formatSize(status.limitBytes)} used`,
  }
}

// ─── Downloading several ───

/** Files put into zips no bigger than `maxBytes` each, because a browser builds a zip in memory. */
export function zipParts<T extends { sizeBytes: number }>(files: T[], maxBytes = 400 * 1024 * 1024): T[][] {
  const parts: T[][] = []
  let room = 0
  for (const file of files) {
    if (parts.length === 0 || file.sizeBytes > room) {
      parts.push([])
      room = maxBytes
    }
    parts[parts.length - 1].push(file)
    room -= file.sizeBytes
  }
  return parts
}

/** A name not used yet: "a.jpg", then "a (2).jpg". Remembers what it gives out in `used`. */
export function freeName(name: string, used: Set<string>): string {
  const ext = name.slice(stemOf(name).length)
  let free = name
  for (let n = 2; used.has(free.toLowerCase()); n += 1) free = `${stemOf(name)} (${n})${ext}`
  used.add(free.toLowerCase())
  return free
}

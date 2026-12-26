// src/lib/media/albums.ts
// Folders shared with families: the rules and every sentence, for staff and for
// parents. The same on the web and in the app. Pure.

import type { AlbumAudience, AlbumFamilies, AlbumLook, AlbumState, MediaAudienceChange, MediaFamilies, MediaFolder, MediaItem } from '@/services/types/mediaLibrary'
import type { ParentAlbum } from '@/services/types/parentAlbums'

const number = (n: number) => n.toLocaleString('en-CA')

/** "12 photos and 1 video". */
export function albumCount({ photos, videos }: { photos: number; videos: number }): string {
  const parts = [
    ...(photos > 0 || videos === 0 ? [`${number(photos)} ${photos === 1 ? 'photo' : 'photos'}`] : []),
    ...(videos > 0 ? [`${number(videos)} ${videos === 1 ? 'video' : 'videos'}`] : []),
  ]
  return parts.join(' and ')
}
/** Photos and videos counted together. */
export const things = (n: number): string => `${number(n)} ${n === 1 ? 'photo or video' : 'photos and videos'}`

// ─── Staff ───

export const PERMISSION_LINE = 'Make sure your school has permission to share photos of these students.'
export const TITLE_MAX = 120
export const MESSAGE_MAX = 1000

export const STATE_NAMES: { value: AlbumState; label: string; none: string }[] = [
  { value: 'waiting', label: 'To review', none: 'Nothing to review. New photos and videos wait here until you approve them.' },
  { value: 'shown', label: 'Families see', none: 'Families see nothing in this album now.' },
  { value: 'hidden', label: 'Hidden', none: 'Nothing is hidden from families.' },
]

/** "12 new items to review", or null. */
export const reviewLine = (waiting: number): string | null => (waiting > 0 ? `${number(waiting)} new ${waiting === 1 ? 'item' : 'items'} to review` : null)

/** On the folder: who sees it, or that something waits. */
export const familyBadge = (f: MediaFamilies): string => (f.waiting > 0 ? `Families · ${number(f.waiting)} to review` : `Families: ${f.who}`)

/** Whether enough is chosen to count the families. */
export const audienceReady = (a: AlbumAudience): boolean => a.scope === 'school' || (a.scope === 'grade' ? a.grades.length > 0 : a.classIds.length > 0)

export const familiesCount = (n: number): string => `${number(n)} ${n === 1 ? 'family' : 'families'}`
/** Who has no account, so can't open it. Null when everyone can. */
export function cannotLine({ families, cannot }: AlbumFamilies): string | null {
  if (cannot === 0) return null
  if (cannot === families) return families === 1 ? 'This family has no parent account yet, so nobody can open the album.' : 'None of these families has a parent account yet, so nobody can open the album.'
  return `${familiesCount(cannot)} ${cannot === 1 ? 'has' : 'have'} no parent account yet. They see the album once they join SchoolMule.`
}

/** What sharing the folder takes in: how many, and what is left out. */
export function includedLines(look: Pick<AlbumLook, 'here' | 'inside' | 'others'>, withSubfolders: boolean): string[] {
  const n = look.here + (withSubfolders ? look.inside : 0)
  return [
    n === 0 ? 'No photos or videos yet.' : `${things(n)}.`,
    ...(look.others > 0 ? [`${number(look.others)} other ${look.others === 1 ? 'file' : 'files'} won’t be shown: families see photos and videos only.`] : []),
  ]
}

/** What families lose by a move or a delete, for the question before it. */
export const familyLines = ({ families }: Pick<MediaAudienceChange, 'families'>): string[] =>
  (families ? [`Families will no longer see ${things(families.files)}${families.albums > 1 ? `, in ${number(families.albums)} albums` : ''}.`] : [])

/** The folders shared with families that this folder is in, itself included, nearest first. */
export function albumsAbove(folders: MediaFolder[], folderId: string | null): MediaFolder[] {
  const byId = new Map(folders.map((f) => [f.folderId, f]))
  const found: MediaFolder[] = []
  const been = new Set<string>()
  for (let at = folderId; at && !been.has(at); at = byId.get(at)?.parentId ?? null) {
    been.add(at)
    const folder = byId.get(at)
    if (folder?.families?.own) found.push(folder)
  }
  return found
}

/** Whether families may see something of these: such a change is asked about first and shown after. */
export function touchesFamilies(folders: MediaFolder[], items: Pick<MediaItem, 'families'>[], folderIds: ReadonlySet<string>): boolean {
  if (items.some((i) => i.families)) return true
  if (folderIds.size === 0) return false
  const parent = new Map(folders.map((f) => [f.folderId, f.parentId]))
  const inside = (id: string): boolean => {
    const been = new Set<string>()
    for (let at: string | null | undefined = id; at && !been.has(at); at = parent.get(at)) {
      if (folderIds.has(at)) return true
      been.add(at)
    }
    return false
  }
  return folders.some((f) => f.families && inside(f.folderId))
}

/** What a file's details say about families; null when it isn't in an album. */
export const itemFamilies = (state: AlbumState | null | undefined): string | null =>
  (!state ? null : state === 'shown' ? 'Families can see this' : state === 'hidden' ? 'Hidden from families' : 'Waiting for review. Families can’t see it yet.')

// ─── Parents ───

/** Albums for one child, or for all of them. */
export const albumsFor = (albums: ParentAlbum[], childId: string | null): ParentAlbum[] =>
  (childId ? albums.filter((a) => a.studentIds.includes(childId)) : albums)

export const albumDay = (iso: string): string => new Date(iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' })

/** "Maya and Omar", when it isn't for every child of a parent with several. */
export function albumChildren(album: Pick<ParentAlbum, 'studentIds'>, children: { studentId: string; name: string }[]): string | null {
  if (children.length < 2) return null
  const named = children.filter((c) => album.studentIds.includes(c.studentId)).map((c) => c.name.split(' ')[0])
  if (named.length === 0 || named.length === children.length) return null
  return named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`
}

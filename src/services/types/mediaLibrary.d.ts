// services/types/mediaLibrary.d.ts: the Media Library, /api/media-library.

export type MediaKind = 'photo' | 'pdf' | 'document'

export interface MediaLibraryStatus {
  enabled: boolean
  /** Holds media.manage: may change anyone's files and folders. */
  canManage: boolean
  usedBytes: number
  limitBytes: number
  maxFileBytes: number
  /** Endings it takes: ".jpg", ".pdf", … */
  accept: string[]
  trashDays: number
}

export interface MediaPerson {
  userId: string | null
  name: string
}

export interface MediaFolder {
  folderId: string
  parentId: string | null
  name: string
  createdBy: MediaPerson
  mine: boolean
}

export interface MediaItem {
  itemId: string
  folderId: string | null
  kind: MediaKind
  name: string
  mimeType: string
  sizeBytes: number
  width: number | null
  height: number | null
  caption: string | null
  pinned: boolean
  /** The clock where the photo was taken, no zone: "2026-12-05T09:30:00". Null when the photo doesn't say. */
  takenAt: string | null
  /** That clock's offset from UTC in minutes, when known. */
  takenOffset: number | null
  takenSource: 'photo' | 'manual' | null
  /** The day it sorts under: the day taken, else the day added. */
  takenDay: string
  addedAt: string
  addedDay: string
  addedBy: MediaPerson
  mine: boolean
  /** False for a photo whose copies couldn't be made: it shows a placeholder. */
  hasPreview: boolean
  thumbUrl: string | null
  deletedAt: string | null
}

export type MediaSort = 'taken' | 'added' | 'name' | 'size'

export interface MediaQuery {
  folder: string | null
  q: string
  type: MediaKind | ''
  by: string
  sort: MediaSort
  dir: 'asc' | 'desc'
}

export interface MediaPage {
  items: MediaItem[]
  /** Hand back for the next page; null at the end. */
  next: string | null
  /** Folders whose name matches a search. */
  folderIds: string[]
}

export type MediaPart = 'original' | 'view' | 'thumb'

/** How to send one stored object, or word that it is already there. */
export type MediaTicket =
  | { stored: true }
  | {
      stored: false
      resumable: { endpoint: string; headers: Record<string, string>; metadata: Record<string, string>; pieceBytes: number }
      put: { url: string; headers: Record<string, string> }
    }

export interface MediaUploadStart {
  itemId: string
  status: 'pending' | 'ready'
  uploads: Partial<Record<MediaPart, MediaTicket>>
  /** Only for a preview made later: handed back to finish it. */
  paths?: { view: string; thumb: string }
}

export interface MediaLink {
  itemId: string
  url: string
  name: string
  sizeBytes: number
}

export interface MediaTrash {
  items: MediaItem[]
  folders: { folderId: string; name: string; deletedAt: string; files: number }[]
  next: string | null
}

export type MediaAction = 'move' | 'pin' | 'unpin' | 'trash' | 'restore' | 'erase'

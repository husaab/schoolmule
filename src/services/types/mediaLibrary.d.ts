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

export type MediaSort = 'taken' | 'added' | 'name' | 'size' | 'person'
/** '' is the open folder (or the search). The others look across folders. */
export type MediaView = '' | 'recent' | 'pinned' | 'trash'

export interface MediaQuery {
  view: MediaView
  folder: string | null
  q: string
  type: MediaKind | ''
  by: string
  sort: MediaSort
  dir: 'asc' | 'desc'
}

/** How many files stand under one heading, loaded or not. `day` is null when the sort has no days. */
export interface MediaRun { pinned: boolean; day: string | null; count: number }

export interface MediaPage {
  items: MediaItem[]
  /** Hand back for the next page; null at the end. */
  next: string | null
  /** Folders whose name matches a search. */
  folderIds: string[]
  /** With the first page only. */
  outline?: MediaRun[]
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

export interface MediaTrashFolder { folderId: string; name: string; deletedAt: string; files: number; mine: boolean }
export interface MediaTrash {
  items: MediaItem[]
  folders: MediaTrashFolder[]
  next: string | null
  outline?: MediaRun[]
}

export type MediaAction = 'move' | 'pin' | 'unpin' | 'trash' | 'restore' | 'erase'

/** Files and folders by id, or everything a place held at a moment less what was taken out again. */
export type MediaTarget =
  | { itemIds: string[]; folderIds: string[]; from?: string | null }
  | { all: Pick<MediaQuery, 'view' | 'folder' | 'q' | 'type' | 'by'>; asOf: string; exceptItemIds: string[]; exceptFolderIds: string[] }

/** What a selection comes to. `allFiles` and `bytes` count what is inside the folders too. */
export interface MediaSummary {
  files: number
  folders: number
  allFiles: number
  bytes: number
  lockedFiles: number
  lockedFolders: number
  allPinned: boolean
  /** Handed back with an action on everything: what arrives later is left alone. */
  asOf: string
}

/** What an action really did. */
export interface MediaDone {
  /** For Undo; null when there is nothing to undo. */
  changeId: string | null
  files: number
  folders: number
  /** Not allowed to this person, and why. */
  left: { files: number; folders: number }
  why: string | null
  /** Moved or deleted by someone else meanwhile. */
  gone: number
  toFolderId?: string | null
  /** Erased inside folders. */
  inside?: number
}
export interface MediaUndone { files: number; folders: number; left: number }

/** One file of a download, and the folders it sits in. */
export interface MediaDownload { itemId: string; name: string; sizeBytes: number; path: string[] }

// services/types/mediaLibrary.d.ts: the Media Library, /api/media-library.

export type MediaKind = 'photo' | 'video' | 'pdf' | 'document'

export interface MediaLibraryStatus {
  enabled: boolean
  /** Holds media.manage: sees and may change everything, whoever added it. */
  canManage: boolean
  /** May share folders with families: manages the library, and the school's own switch is on. */
  families?: boolean
  /** May keep files and folders of their own. Without it they only have what is shared with them. */
  canOwn: boolean
  /** Changes whenever what they may see or do does. */
  stamp: string
  usedBytes: number
  limitBytes: number
  maxFileBytes: number
  /** The largest video it takes. */
  maxVideoBytes: number
  /** Endings it takes: ".jpg", ".pdf", … */
  accept: string[]
  trashDays: number
}

/** No library for them. `on`: the school has one, so something may still be shared with them. */
export interface MediaLibraryOff { enabled: false; on: boolean }

export interface MediaPerson {
  userId: string | null
  name: string
}

/** Who else can see something: by name, or all staff. Admins always can. */
export interface MediaShared { everyone: boolean; names: string[]; more: number }

/** `waiting`: new items nobody has approved or hidden yet. */
export interface MediaFamilies { title: string; who: string; own: boolean; waiting: number }
export type AlbumState = 'waiting' | 'shown' | 'hidden'

export interface MediaFolder {
  folderId: string
  parentId: string | null
  name: string
  createdBy: MediaPerson
  mine: boolean
  /** May upload to it, make folders in it and move things into it. */
  canAdd: boolean
  /** May rename, move and delete it. */
  canEdit: boolean
  /** May share it and change who has access. */
  canShare: boolean
  shared: MediaShared | null
  /** The album families see it in: shared itself (`own`), or inside one that is. */
  families?: MediaFamilies | null
  /** Folders with the same one let in the same people. '' lets in nobody else. */
  audience: string
  /** Shared with this person and still on their list: when, and by whom. */
  sharedAt: string | null
  sharedBy: string | null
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
  /** May change and delete it; in the trash, erase it. */
  canEdit: boolean
  canShare: boolean
  shared: MediaShared | null
  /** In a folder shared with families: seen by them, waiting for a yes, or hidden. */
  families?: AlbumState | null
  /** In Shared with me: when, and by whom. */
  sharedAt: string | null
  sharedBy: string | null
  /** False for a photo whose copies couldn't be made: it shows a placeholder. */
  hasPreview: boolean
  /** Only for a video. It plays once `ready`; its original can be downloaded all along. */
  video: { state: 'preparing' | 'ready' | 'failed'; durationMs: number | null } | null
  thumbUrl: string | null
  deletedAt: string | null
}

/** 'shared' is Shared with me's own order, the newest first. */
export type MediaSort = 'taken' | 'added' | 'name' | 'size' | 'person' | 'shared'
/** '' is the open folder (or the search). The others look across folders. */
export type MediaView = '' | 'recent' | 'pinned' | 'shared' | 'trash'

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
  /** With a video: its large still. */
  poster?: string | null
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

// ─── Sharing ───

export type MediaLevel = 'view' | 'add' | 'edit'
export interface MediaStaff { userId: string; name: string; photoUrl: string | null; /** Sees everything anyway. */ manages: boolean }
/** One line of who has access. `userId` null is all staff. */
export interface MediaAccess {
  userId: string | null
  name: string | null
  photoUrl: string | null
  level: MediaLevel | 'mixed'
  /** 'link': they opened a link that any staff member may use. */
  via: 'person' | 'link'
  /** Of the things being shared, how many they have. */
  count: number
  /** The folder it comes from; `name` null is one this person can't see. Null: given on the thing itself. */
  from: { folderId: string | null; name: string | null } | null
  /** Made that folder. */
  owner: boolean
  canChange: boolean
}
export interface MediaSharing {
  count: number
  files: number
  folders: number
  /** Of what was chosen, how many aren't this person's to share. */
  left: number
  name: string | null
  owner: { userId: string | null; name: string; photoUrl: string | null } | null
  link: 'people' | 'staff' | 'mixed'
  people: MediaAccess[]
}
/** What a move or a delete would change, said before it happens. `families`: what they would no longer see. */
export interface MediaAudienceChange { more: number; fewer: number; files: number; folders: number; families?: { files: number; albums: number } }
/** Where a copied link leads. */
export interface MediaOpened { folderId: string | null; itemId: string | null; atTop: boolean }

/** One file of a download, and the folders it sits in. */
export interface MediaDownload { itemId: string; name: string; sizeBytes: number; path: string[] }

// ─── Albums: a folder shared with families ───

export type AlbumScope = 'school' | 'grade' | 'class'
export interface AlbumAudience { scope: AlbumScope; grades: string[]; classIds: string[] }
export interface AlbumAudienceOptions {
  grades: { grade: string; students: number }[]
  classes: { classId: string; label: string; students: number }[]
}
/** `cannot`: families where nobody has an account, so nobody can open the album yet. */
export interface AlbumFamilies { students: number; families: number; cannot: number }

export interface FolderAlbum extends AlbumAudience {
  title: string
  message: string | null
  coverItemId: string | null
  who: string
  withSubfolders: boolean
  /** False once it was stopped: the rest is how it last was. */
  shared: boolean
  sharedAt: string
  toldAt: string | null
  /** Asked to tell families, and waiting for the copies. */
  telling: boolean
}
/** The Share with families window. */
export interface AlbumLook {
  folderId: string
  name: string
  album: FolderAlbum | null
  withSubfolders: boolean
  /** The moment it was counted. */
  asOf: string
  /** Photos and videos in the folder itself, and in the folders inside it. */
  here: number
  inside: number
  /** Files families are never shown. */
  others: number
  /** Both kinds of what the album takes in, whatever their state. */
  photos: number
  videos: number
  counts: Record<AlbumState, number>
  /** Approved, and their copies for families aren't made yet. */
  preparing: number
  /** With an approval: how many changed. */
  files?: number
}
export interface AlbumItem extends MediaItem { state: AlbumState }
export interface AlbumPage { items: AlbumItem[]; next: string | null }
export interface AlbumText { title: string; message: string; coverItemId: string | null }
export interface AlbumShare extends AlbumText, AlbumAudience { withSubfolders: boolean; hideIds: string[]; /** Hidden last time, and to be seen now. */ showIds: string[]; asOf: string; tell: boolean }

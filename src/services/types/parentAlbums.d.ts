// services/types/parentAlbums.d.ts: photo albums as a parent has them, /api/parent-portal/albums.

export interface ParentAlbum {
  albumId: string
  title: string
  sharedAt: string
  photos: number
  videos: number
  coverUrl: string | null
  /** Which of their children it is for. */
  studentIds: string[]
}

export interface ParentAlbumItem {
  itemId: string
  kind: 'photo' | 'video'
  caption: string | null
  width: number | null
  height: number | null
  durationMs: number | null
  thumbUrl: string | null
}

export interface ParentAlbumPage {
  albumId: string
  title: string
  message: string | null
  sharedAt: string
  photos: number
  videos: number
  items: ParentAlbumItem[]
  next: string | null
}

export interface ParentAlbumLink { itemId: string; url: string; sizeBytes: number; poster?: string | null; name?: string }

// src/store/useMediaLibraryStore.ts
// Whether this account has a Media Library, what they may do in it and how full
// it is. The sidebar shows the link only while it does: it asks again now and
// then, so the link comes soon after a first share and goes with the last one.

import { create } from 'zustand'
import { getMediaStatus } from '@/services/mediaLibraryService'
import type { MediaLibraryStatus } from '@/services/types/mediaLibrary'
import { useUserStore } from '@/store/useUserStore'

const FRESH_MS = 30_000
/** How often the menu asks again, where the school has a library. */
export const MEDIA_ASK_MS = 60_000

/** Whose answer this is: another sign-in or a view switch asks again. */
export const mediaOwner = (user: { id?: string | null; role?: string | null; school?: string | null } | null | undefined): string | null =>
  user?.id && (user.role === 'ADMIN' || user.role === 'TEACHER') ? `${user.id}:${user.role}:${user.school}` : null

interface MediaLibraryState {
  owner: string | null
  /** Null until the server has answered, or when there is no library for them. */
  status: MediaLibraryStatus | null
  loaded: boolean
  /** The school has a library, whether or not this person has anything in it. */
  on: boolean
  failed: boolean
  loadedAt: number
  load: (force?: boolean) => Promise<void>
}

export const useMediaLibraryStore = create<MediaLibraryState>((set, get) => ({
  owner: null,
  status: null,
  loaded: false,
  on: false,
  failed: false,
  loadedAt: 0,
  load: async (force = false) => {
    const owner = mediaOwner(useUserStore.getState().user)
    if (!owner) return
    const now = get()
    if (!force && now.owner === owner && now.loaded && Date.now() - now.loadedAt < FRESH_MS) return
    if (now.owner !== owner) set({ owner, status: null, loaded: false, on: false, failed: false })
    try {
      const answer = await getMediaStatus()
      if (get().owner !== owner) return
      set({ status: 'usedBytes' in answer ? answer : null, on: 'usedBytes' in answer || answer.on, loaded: true, failed: false, loadedAt: Date.now() })
    } catch {
      // The link stays as it was; the page offers Try again.
      if (get().owner === owner) set({ failed: true })
    }
  },
}))

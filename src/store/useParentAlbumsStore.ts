import { create } from 'zustand';
import { listParentAlbums } from '@/services/parentAlbumsService';
import type { ParentAlbum } from '@/services/types/parentAlbums';
import { useSchoolYearStore } from '@/store/useSchoolYearStore';
import { useUserStore } from '@/store/useUserStore';

// The photo albums shared with this parent: whether the menu shows Photos, and
// what /parent/photos lists. Asked for by the sidebar on every page, so read at
// most once a minute; the page itself asks again (force). What is kept belongs
// to one account, view, school and school year. A failed read keeps what was
// there and waits out the minute too.

export const PARENT_PHOTOS_PATH = '/parent/photos';
export const PARENT_ALBUMS_FRESH_MS = 60_000;

type OwnerUser = { id?: string | null; role?: string | null; school?: string | null } | null | undefined;
export const parentAlbumsOwner = (user: OwnerUser, yearId: string | null | undefined): string | null =>
  user?.id ? `${user.id}:${user.role}:${user.school}:${yearId ?? ''}` : null;
const viewer = () => parentAlbumsOwner(useUserStore.getState().user, useSchoolYearStore.getState().selectedYearId);

interface ParentAlbumsStore {
  /** Null until read. */
  albums: ParentAlbum[] | null;
  failed: boolean;
  loadedAt: number;
  owner: string | null;
  load: (force?: boolean) => Promise<void>;
}

const EMPTY = { albums: null, failed: false, loadedAt: 0 };
let inFlight: { owner: string; promise: Promise<void> } | null = null;

export const useParentAlbumsStore = create<ParentAlbumsStore>((set, get) => ({
  ...EMPTY,
  owner: null,
  load: (force = false) => {
    const owner = viewer();
    if (get().owner !== owner) set({ ...EMPTY, owner });
    if (!owner) return Promise.resolve();
    if (!force && Date.now() - get().loadedAt < PARENT_ALBUMS_FRESH_MS) return Promise.resolve();
    if (inFlight?.owner === owner) return inFlight.promise;
    const promise = listParentAlbums()
      .then((albums) => { if (viewer() === owner) set({ albums, failed: false, loadedAt: Date.now(), owner }); })
      .catch(() => { if (viewer() === owner) set({ failed: true, loadedAt: Date.now() }); })
      .finally(() => { if (inFlight?.promise === promise) inFlight = null; });
    inFlight = { owner, promise };
    return promise;
  },
}));

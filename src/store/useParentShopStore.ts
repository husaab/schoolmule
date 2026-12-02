import { create } from 'zustand';
import { getParentShop } from '@/services/parentShopService';
import type { ParentShop } from '@/services/types/shop';
import { useUserStore } from '@/store/useUserStore';

// The parent's shop (GET /parent-portal/shop): whether the parent menu shows
// Shop, and what /parent/shop shows (the shop's card and My orders). The
// sidebar mounts with every page, so it is read at most once a minute; the
// Shop page asks again (force) each time it opens, showing what is kept
// meanwhile.
//
// What is kept belongs to one account, view and school (as
// useShopOrdersStore's count does): another sign-in, or a switch of view,
// starts again from nothing instead of showing the last account's orders.
// A failed read is remembered for the minute too, so a server without the
// route isn't asked on every page.

export const PARENT_SHOP_FRESH_MS = 60_000;

type OwnerUser = { id?: string | null; role?: string | null; school?: string | null } | null | undefined;

/** Whose answer this is: the account, its view and its school. */
export const parentShopOwner = (user: OwnerUser): string | null =>
  user?.id ? `${user.id}:${user.role}:${user.school}` : null;

const viewer = (): string | null => parentShopOwner(useUserStore.getState().user);

interface ParentShopStore {
  /** Null until read (or after a failed first read). */
  shop: ParentShop | null;
  /** The last read failed (what is kept, if anything, is older). */
  failed: boolean;
  /** When it was last asked for, answered or not. */
  loadedAt: number;
  /** The account the values are for. */
  owner: string | null;
  load: (force?: boolean) => Promise<void>;
}

const EMPTY = { shop: null, failed: false, loadedAt: 0 };

let inFlight: { owner: string | null; promise: Promise<void> } | null = null;

export const useParentShopStore = create<ParentShopStore>((set, get) => ({
  ...EMPTY,
  owner: null,
  load: (force = false) => {
    const owner = viewer();
    if (get().owner !== owner) set({ ...EMPTY, owner });
    if (!owner) return Promise.resolve();
    if (!force && Date.now() - get().loadedAt < PARENT_SHOP_FRESH_MS) return Promise.resolve();
    if (inFlight && inFlight.owner === owner) return inFlight.promise;
    const promise = getParentShop()
      .then((res) => {
        // An answer for an account that has since signed out is dropped.
        if (viewer() !== owner) return;
        set({ shop: res.data ?? null, failed: false, loadedAt: Date.now(), owner });
      })
      .catch(() => {
        if (viewer() !== owner) return;
        set({ failed: true, loadedAt: Date.now() });
      })
      .finally(() => { if (inFlight?.promise === promise) inFlight = null; });
    inFlight = { owner, promise };
    return promise;
  },
}));

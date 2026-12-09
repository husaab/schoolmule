import { create } from 'zustand';
import { getShopSummary } from '@/services/shopService';
import { useUserStore } from '@/store/useUserStore';

// The count of New shop orders, for the badge beside Shop in the sidebar and
// on the Admin Panel's Shop tool, the shop's link, and the school's low-stock
// mark (slice 5: Products and Stock call a size low at it). Read from
// GET /shop/summary at most once a minute (the sidebar mounts with every
// page); the Orders screen and the order panel set the count straight away
// when they know better.
//
// What is kept belongs to one account at one school: another sign-in, or a
// switch of view, starts again from nothing instead of showing the last
// account's count.

export const SHOP_ORDERS_FRESH_MS = 60_000;

/** Whose count this is: the account, its view and its school. */
const viewer = (): string | null => {
  const user = useUserStore.getState().user;
  return user?.id ? `${user.id}:${user.role}:${user.school}` : null;
};

interface ShopOrdersStore {
  /** Null until known (or from a server without slice 3). */
  newOrders: number | null;
  /** The shop's public path, from the summary. */
  shopPath: string | null;
  /** The school's low mark from the summary; null until known (read it with lib/shop lowMark). */
  lowStockAt: number | null;
  /** When the summary was last read (a count set by a screen doesn't count as that). */
  loadedAt: number;
  /** The account the values are for. */
  owner: string | null;
  load: (force?: boolean) => Promise<void>;
  setNewOrders: (count: number) => void;
}

const EMPTY = { newOrders: null, shopPath: null, lowStockAt: null, loadedAt: 0 };

let inFlight: { owner: string | null; promise: Promise<void> } | null = null;

export const useShopOrdersStore = create<ShopOrdersStore>((set, get) => ({
  ...EMPTY,
  owner: null,
  load: (force = false) => {
    const owner = viewer();
    if (get().owner !== owner) set({ ...EMPTY, owner });
    if (!force && Date.now() - get().loadedAt < SHOP_ORDERS_FRESH_MS) return Promise.resolve();
    if (inFlight && inFlight.owner === owner) return inFlight.promise;
    const promise = getShopSummary()
      .then((res) => {
        // An answer for an account that has since signed out is dropped.
        if (viewer() !== owner) return;
        set({
          newOrders: typeof res.data.newOrders === 'number' ? res.data.newOrders : null,
          shopPath: res.data.shop?.path ?? null,
          lowStockAt: typeof res.data.lowStockAt === 'number' ? res.data.lowStockAt : null,
          loadedAt: Date.now(),
          owner,
        });
      })
      .catch(() => {})
      .finally(() => { if (inFlight?.promise === promise) inFlight = null; });
    inFlight = { owner, promise };
    return promise;
  },
  setNewOrders: (count) => {
    const owner = viewer();
    set(get().owner === owner ? { newOrders: count } : { ...EMPTY, owner, newOrders: count });
  },
}));

import { create } from 'zustand';
import { listHandoutOrders } from '@/services/shopHandoutService';
import { useUserStore } from '@/store/useUserStore';

// How many orders are waiting to be handed out, for the badge beside Shop in
// the sidebar of someone who holds only `shop.handout` (slice 5). They can't
// read the shop's summary (403), so the count comes from the Hand out list
// itself: read at most once a minute, and set straight away by the Hand out
// screen whenever it shows the whole list.
//
// What is kept belongs to one account at one school: another sign-in, or a
// switch of view, starts again from nothing.

export const HANDOUT_FRESH_MS = 60_000;

const viewer = (): string | null => {
  const user = useUserStore.getState().user;
  return user?.id ? `${user.id}:${user.role}:${user.school}` : null;
};

interface ShopHandoutStore {
  /** Orders waiting (New or Ready, not fully handed over); null until known. */
  waiting: number | null;
  loadedAt: number;
  owner: string | null;
  load: (force?: boolean) => Promise<void>;
  setWaiting: (count: number) => void;
}

let inFlight: { owner: string | null; promise: Promise<void> } | null = null;

export const useShopHandoutStore = create<ShopHandoutStore>((set, get) => ({
  waiting: null,
  loadedAt: 0,
  owner: null,
  load: (force = false) => {
    const owner = viewer();
    if (get().owner !== owner) set({ waiting: null, loadedAt: 0, owner });
    if (!force && Date.now() - get().loadedAt < HANDOUT_FRESH_MS) return Promise.resolve();
    if (inFlight && inFlight.owner === owner) return inFlight.promise;
    const promise = listHandoutOrders()
      .then((res) => {
        if (viewer() !== owner) return;
        set({ waiting: res.data.orders.length, loadedAt: Date.now(), owner });
      })
      .catch(() => {})
      .finally(() => { if (inFlight?.promise === promise) inFlight = null; });
    inFlight = { owner, promise };
    return promise;
  },
  setWaiting: (count) => {
    const owner = viewer();
    set({ waiting: count, loadedAt: Date.now(), owner });
  },
}));

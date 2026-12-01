import { create } from 'zustand';
import { getShopSummary } from '@/services/shopService';

// The count of New shop orders, for the badge beside Shop in the sidebar and
// on the Admin Panel's Shop tool. Read from GET /shop/summary at most once a
// minute (the sidebar mounts with every page); the Orders screen and the order
// panel set it straight away when they know better.

const FRESH_MS = 60_000;

interface ShopOrdersStore {
  /** Null until known (or from a server without slice 3). */
  newOrders: number | null;
  /** The shop's public path, from the same answer. */
  shopPath: string | null;
  loadedAt: number;
  load: (force?: boolean) => Promise<void>;
  setNewOrders: (count: number) => void;
}

let inFlight: Promise<void> | null = null;

export const useShopOrdersStore = create<ShopOrdersStore>((set, get) => ({
  newOrders: null,
  shopPath: null,
  loadedAt: 0,
  load: (force = false) => {
    if (!force && Date.now() - get().loadedAt < FRESH_MS) return Promise.resolve();
    if (inFlight) return inFlight;
    inFlight = getShopSummary()
      .then((res) => {
        set({
          newOrders: typeof res.data.newOrders === 'number' ? res.data.newOrders : null,
          shopPath: res.data.shop?.path ?? null,
          loadedAt: Date.now(),
        });
      })
      .catch(() => {})
      .finally(() => { inFlight = null; });
    return inFlight;
  },
  setNewOrders: (count) => set({ newOrders: count, loadedAt: Date.now() }),
}));

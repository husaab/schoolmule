// src/store/useListImportStore.ts
// Whether this server brings in lists (GET /list-import says `enabled: false`,
// or answers 404, where it doesn't): the Admin Panel lists the tool only once it is known to. Asked
// once for each account; a failed ask is tried again on the next page.

import { create } from 'zustand'
import { listImports } from '@/services/listImportService'

interface ListImportState {
  /** Whose answer this is (`${user}:${school}`). */
  owner: string | null
  /** Null until the server has said. */
  on: boolean | null
  asking: boolean
  ask: (owner: string) => Promise<void>
}

export const useListImportStore = create<ListImportState>((set, get) => ({
  owner: null,
  on: null,
  asking: false,
  ask: async (owner) => {
    const now = get()
    if (now.owner === owner && (now.on !== null || now.asking)) return
    set({ owner, on: null, asking: true })
    try {
      const { enabled } = await listImports()
      if (get().owner === owner) set({ on: enabled, asking: false })
    } catch {
      if (get().owner === owner) set({ asking: false })
    }
  },
}))

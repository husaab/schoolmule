// src/store/useStaffDirectoryStore.ts
// Whether the school lets families see its staff directory (GET
// /staff/settings), read once per school and session: the parent menu leaves
// Staff Directory out when it is staff only, and the parent page explains
// instead of listing. The admin page sets it (PUT) and updates this copy.

import { create } from 'zustand'
import { getStaffDirectorySettings, updateStaffDirectorySettings } from '@/services/staffService'

interface StaffDirectoryState {
  /** The school the answer is for. */
  school: string | null
  /** null until read. */
  visibleToFamilies: boolean | null
  loading: boolean
  /** Read it for this school, unless it is already known (or `force`). */
  load: (school: string, force?: boolean) => Promise<void>
  /** Save a new answer; resolves to it, or throws the API's error. */
  setVisibleToFamilies: (school: string, visible: boolean) => Promise<boolean>
}

export const useStaffDirectoryStore = create<StaffDirectoryState>((set, get) => ({
  school: null,
  visibleToFamilies: null,
  loading: false,
  load: async (school, force = false) => {
    const state = get()
    if (!force && state.school === school && (state.visibleToFamilies !== null || state.loading)) return
    set({ school, loading: true, ...(state.school === school ? {} : { visibleToFamilies: null }) })
    try {
      const res = await getStaffDirectorySettings()
      if (get().school === school) set({ visibleToFamilies: res.data.visibleToFamilies !== false, loading: false })
    } catch {
      // Unknown: the menu keeps the item and the page tries the list itself.
      if (get().school === school) set({ loading: false })
    }
  },
  setVisibleToFamilies: async (school, visible) => {
    const res = await updateStaffDirectorySettings(visible)
    const saved = res.data.visibleToFamilies !== false
    set({ school, visibleToFamilies: saved, loading: false })
    return saved
  },
}))

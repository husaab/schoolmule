// src/store/useCornerStore.ts
// What stands along the bottom of the screen, so the upload panel, the Undo
// message, the phone's selection bar and Muley keep out of each other's way.

import { create } from 'zustand'
import type { Rect } from '@/lib/media/corner'

interface CornerState {
  /** Muley's button or panel; null when it isn't on this page. */
  muley: Rect | null
  /** Heights, 0 when not there. */
  bar: number
  tray: number
  setMuley: (muley: Rect | null) => void
  setBar: (bar: number) => void
  setTray: (tray: number) => void
}

const same = (a: Rect | null, b: Rect | null) => a === b || (a !== null && b !== null && a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom)

export const useCornerStore = create<CornerState>((set) => ({
  muley: null,
  bar: 0,
  tray: 0,
  setMuley: (muley) => set((s) => (same(s.muley, muley) ? s : { muley })),
  setBar: (bar) => set((s) => (s.bar === bar ? s : { bar })),
  setTray: (tray) => set((s) => (s.tray === tray ? s : { tray })),
}))

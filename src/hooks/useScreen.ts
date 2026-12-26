// src/hooks/useScreen.ts
// The window's size less its scrollbar, and where the page starts beside a
// docked sidebar. For things placed by arithmetic.
'use client'

import { useSyncExternalStore } from 'react'

interface Screen { width: number; height: number; pageLeft: number }
const SERVER: Screen = { width: 1280, height: 800, pageLeft: 0 }
let last = SERVER

function read(): Screen {
  const width = document.documentElement.clientWidth
  const height = window.innerHeight
  const pageLeft = window.matchMedia('(min-width: 1024px)').matches ? (document.getElementById('mobile-sidebar')?.offsetWidth ?? 0) : 0
  if (last.width !== width || last.height !== height || last.pageLeft !== pageLeft) last = { width, height, pageLeft }
  return last
}
const listen = (changed: () => void) => {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}

export const useScreen = (): Screen => useSyncExternalStore(listen, read, () => SERVER)

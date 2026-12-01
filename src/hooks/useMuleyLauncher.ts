// src/hooks/useMuleyLauncher.ts
// Where this person last left Muley's button on this device, and whether they
// tucked it away (lib/muley/launcher), remembered in localStorage. Storage that
// is blocked or full only means the spot lasts for this visit.
'use client'

import { useCallback, useState } from 'react'
import { launcherKey, readLauncher, writeLauncher, type LauncherSpot } from '@/lib/muley/launcher'

const recall = (key: string): LauncherSpot => {
  if (typeof window === 'undefined') return readLauncher(null)
  try {
    return readLauncher(window.localStorage.getItem(key))
  } catch {
    return readLauncher(null)
  }
}

export function useMuleyLauncher(userId: string | null | undefined): [LauncherSpot, (spot: LauncherSpot) => void] {
  const key = launcherKey(userId)
  const [state, setState] = useState(() => ({ key, spot: recall(key) }))
  // Another person signed in on this device: their own spot.
  if (state.key !== key) setState({ key, spot: recall(key) })

  const place = useCallback(
    (spot: LauncherSpot) => {
      try {
        window.localStorage.setItem(key, writeLauncher(spot))
      } catch {
        // Blocked or full storage: the button still moves for this visit.
      }
      setState({ key, spot })
    },
    [key],
  )

  return [state.key === key ? state.spot : recall(key), place]
}

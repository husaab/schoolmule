// src/hooks/useMuleyPanelSize.ts
// The Muley panel size this person last picked on this device (lib/muley/
// panelSize), remembered in localStorage. Storage that is blocked or full only
// means the choice lasts for this visit.
'use client'

import { useCallback, useState } from 'react'
import { panelSizeKey, readPanelSize, type PanelSize } from '@/lib/muley/panelSize'

const recall = (key: string): PanelSize => {
  if (typeof window === 'undefined') return readPanelSize(null)
  try {
    return readPanelSize(window.localStorage.getItem(key))
  } catch {
    return readPanelSize(null)
  }
}

export function useMuleyPanelSize(userId: string | null | undefined): [PanelSize, (size: PanelSize) => void] {
  const key = panelSizeKey(userId)
  const [state, setState] = useState(() => ({ key, size: recall(key) }))
  // Another person signed in on this device: their own choice.
  if (state.key !== key) setState({ key, size: recall(key) })

  const choose = useCallback(
    (size: PanelSize) => {
      try {
        window.localStorage.setItem(key, size)
      } catch {
        // Blocked or full storage: the size still changes for this visit.
      }
      setState({ key, size })
    },
    [key],
  )

  return [state.key === key ? state.size : recall(key), choose]
}

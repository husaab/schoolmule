// src/hooks/useMediaView.ts
// How this person likes the Media Library on this device: grid or list, small
// or large pictures, the details panel open or not.
'use client'

import { useCallback, useState } from 'react'

export interface MediaViewChoice { view: 'grid' | 'list'; large: boolean; details: boolean }
const START: MediaViewChoice = { view: 'grid', large: false, details: false }

export function useMediaView(userId: string | null | undefined): [MediaViewChoice, (change: Partial<MediaViewChoice>) => void] {
  const key = `sm.mediaView:${userId ?? ''}`
  const [choice, setChoice] = useState<MediaViewChoice>(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) ?? '{}') as Partial<MediaViewChoice>
      return { view: saved.view === 'list' ? 'list' : 'grid', large: saved.large === true, details: saved.details === true }
    } catch {
      return START
    }
  })
  const change = useCallback((part: Partial<MediaViewChoice>) => setChoice((was) => {
    const next = { ...was, ...part }
    try {
      window.localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Blocked or full storage: it lasts for this visit.
    }
    return next
  }), [key])
  return [choice, change]
}

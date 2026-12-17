'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { BUILTIN_SOUNDS } from '@/lib/bells/sounds'
import type { BellSound } from '@/services/types/bells'
import { playPart } from './playPart'

/** Plays a bell sound on this computer, one at a time: the part of it that rings. */
export function useSoundPreview(sounds: readonly BellSound[]) {
  const halt = useRef<(() => void) | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)

  const stop = useCallback(() => {
    halt.current?.()
    halt.current = null
    setPlaying(null)
  }, [])

  useEffect(() => stop, [stop])

  const toggle = useCallback(
    (sound: string) => {
      const again = playing === sound
      stop()
      if (again) return
      const builtin = BUILTIN_SOUNDS.find((s) => s.id === sound)
      const own = builtin ? null : sounds.find((s) => s.id === sound)
      const src = builtin ? `/bells/${builtin.key}.mp3` : own?.url
      if (!src) return
      const mine = playPart(new Audio(src), { startMs: own?.startMs ?? null, endMs: own?.endMs ?? null }, () => {
        if (halt.current === mine) stop()
      })
      halt.current = mine
      setPlaying(sound)
    },
    [playing, sounds, stop],
  )

  return { playing, toggle, stop }
}

export type SoundPreview = ReturnType<typeof useSoundPreview>

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { BUILTIN_SOUNDS } from '@/lib/bells/sounds'
import type { BellSound } from '@/services/types/bells'

/** Plays a bell sound on this computer, one at a time. */
export function useSoundPreview(sounds: readonly BellSound[]) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)

  const stop = useCallback(() => {
    audio.current?.pause()
    audio.current = null
    setPlaying(null)
  }, [])

  useEffect(() => stop, [stop])

  const toggle = useCallback(
    (sound: string) => {
      const again = playing === sound
      stop()
      if (again) return
      const builtin = BUILTIN_SOUNDS.find((s) => s.id === sound)
      const src = builtin ? `/bells/${builtin.key}.mp3` : sounds.find((s) => s.id === sound)?.url
      if (!src) return
      const a = new Audio(src)
      audio.current = a
      const done = () => {
        if (audio.current === a) stop()
      }
      a.onended = done
      a.onerror = done
      setPlaying(sound)
      a.play().catch(done)
    },
    [playing, sounds, stop],
  )

  return { playing, toggle, stop }
}

export type SoundPreview = ReturnType<typeof useSoundPreview>

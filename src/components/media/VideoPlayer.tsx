// A video in the media viewer: the browser's own player (play, seek, volume,
// full screen), loading nothing but its still until it is played, plus keys
// that work the same in every browser. When its address dies part way, the
// next one goes on from the same moment.
'use client'

import { useEffect, useRef, type MutableRefObject } from 'react'

const SEEK = 5
export interface VideoPlace { at: number; playing: boolean }

export default function VideoPlayer({ url, poster, name, places, id, onBroken, keysRef }: {
  url: string
  poster?: string | null
  name: string
  /** How far it got and whether it was playing, kept by the viewer: a new address mounts a new player. */
  places: Map<string, VideoPlace>
  id: string
  onBroken: () => void
  /** Filled with what a key does here; true when it did something. */
  keysRef: MutableRefObject<((e: KeyboardEvent) => boolean) | null>
}) {
  const video = useRef<HTMLVideoElement>(null)
  const note = (change: Partial<VideoPlace>) => places.set(id, { at: 0, playing: false, ...places.get(id), ...change })

  useEffect(() => {
    keysRef.current = (e) => {
      const el = video.current
      if (!el || e.ctrlKey || e.metaKey || e.altKey) return false
      const inside = e.target === el
      const onButton = e.target instanceof HTMLElement && Boolean(e.target.closest('button, a'))
      if ((e.key === ' ' && !onButton) || e.key === 'k') {
        if (el.paused) void el.play().catch(() => {})
        else el.pause()
      } else if (inside && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + (e.key === 'ArrowRight' ? SEEK : -SEEK)))
      } else if (inside && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        el.volume = Math.max(0, Math.min(1, el.volume + (e.key === 'ArrowUp' ? 0.1 : -0.1)))
      } else if (e.key === 'm') {
        el.muted = !el.muted
      } else if (e.key === 'f') {
        if (document.fullscreenElement) void document.exitFullscreen()
        else void el.requestFullscreen?.().catch(() => {})
      } else return false
      return true
    }
    return () => { keysRef.current = null }
  }, [keysRef])

  // A fresh address after the last one died: go on playing.
  useEffect(() => { if (places.get(id)?.playing) void video.current?.play().catch(() => {}) }, [url, places, id])

  return (
    <video
      ref={video}
      src={url}
      poster={poster ?? undefined}
      aria-label={name}
      controls
      playsInline
      preload="none"
      onLoadedMetadata={(e) => { e.currentTarget.currentTime = places.get(id)?.at ?? 0 }}
      onTimeUpdate={(e) => { if (e.currentTarget.currentTime > 0) note({ at: e.currentTarget.currentTime }) }}
      onSeeking={(e) => note({ at: e.currentTarget.currentTime })}
      onPlay={() => { note({ playing: true }) }}
      onPause={(e) => { if (!e.currentTarget.error) note({ playing: false }) }}
      onError={onBroken}
      className="h-full w-full bg-black object-contain"
    />
  )
}

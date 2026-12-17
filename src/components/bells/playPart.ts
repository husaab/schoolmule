// Plays part of a sound on this computer: the page's Play buttons and the
// trim dialog. (A bell device plays through Web Audio instead: webBellPlatform.)

import type { BellSoundPart } from '@/services/types/bells'

/**
 * Plays `audio` from the part's start to its end (null: the file's own), and
 * calls `onEnd` once when it stops by itself. `onTime` hears where it is, in ms.
 * Returns a stop that calls neither.
 */
export function playPart(
  audio: HTMLAudioElement,
  part: BellSoundPart,
  onEnd: () => void,
  onTime?: (ms: number) => void,
): () => void {
  let frame = 0
  let over = false
  const stop = () => {
    if (over) return
    over = true
    cancelAnimationFrame(frame)
    audio.pause()
    audio.onended = audio.onerror = audio.ontimeupdate = null
  }
  const end = () => {
    if (over) return
    stop()
    onEnd()
  }
  const check = () => {
    if (over) return
    const ms = audio.currentTime * 1000
    onTime?.(ms)
    if (part.endMs !== null && ms >= part.endMs) end()
  }
  // Every frame while the page is in front, a few times a second behind another tab.
  const watch = () => {
    check()
    if (!over) frame = requestAnimationFrame(watch)
  }
  audio.onended = end
  audio.onerror = end
  audio.ontimeupdate = check
  // Before the file has loaded this is where it will start. play() runs now,
  // in the click: iPad Safari loads nothing until then, and plays nothing later.
  audio.currentTime = (part.startMs ?? 0) / 1000
  audio.play().then(() => { if (!over) frame = requestAnimationFrame(watch) }, end)
  return stop
}

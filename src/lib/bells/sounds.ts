// src/lib/bells/sounds.ts
// The sounds every school has. The files are public/bells/<key>.mp3 (made by
// scripts/make-bell-sounds.mjs), and assets/bells in the app.

export const DEFAULT_SOUND = 'builtin:bell'

export const BUILTIN_SOUNDS = [
  { id: 'builtin:bell', key: 'bell', name: 'Classic bell' },
  { id: 'builtin:chime', key: 'chime', name: 'Three-note chime' },
  { id: 'builtin:tone', key: 'tone', name: 'Soft tone' },
] as const

export const RING_SECONDS = [5, 10, 15, 20, 30, 45, 60] as const

/** A school's own sound file is at most this big (the server and storage agree). */
export const MAX_SOUND_BYTES = 20 * 1024 * 1024

export const soundName = (sound: string, own: readonly { id: string; name: string }[]): string =>
  BUILTIN_SOUNDS.find((s) => s.id === sound)?.name ?? own.find((s) => s.id === sound)?.name ?? 'Removed sound'

/**
 * A sound far too quiet to hear plays the whole time the bells are on: a
 * Bluetooth speaker that hears nothing goes to sleep, and wakes too slowly
 * to play the start of a bell. If a school's amplifier hums, lower this.
 */
export const KEEPALIVE_HZ = 30
export const KEEPALIVE_GAIN = 0.002

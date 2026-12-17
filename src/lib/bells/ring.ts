// src/lib/bells/ring.ts
// How long a sound plays: both the web page and the app follow this.

/** The end of every ring fades, so a cut never clicks in the speakers. */
export const FADE_MS = 150
/** "Whole sound" plays to the end of the sound, but never for longer than this. */
export const MAX_WHOLE_MS = 10 * 60_000
/** The part of a sound the office keeps is never shorter than this (the server's MIN_PLAY_MS). */
export const MIN_PART_MS = 500
/** Where an end of the part can sit: every tenth of a second. */
export const STEP_MS = 100

/** "Whole sound" (`ringSeconds` null) plays the part once, ten minutes at most; otherwise it repeats or is cut to fit. */
export const ringPlan = (durationMs: number, ringSeconds: number | null | undefined): { loop: boolean; totalMs: number } => {
  if (!ringSeconds) return { loop: false, totalMs: Math.min(durationMs, MAX_WHOLE_MS) }
  const totalMs = ringSeconds * 1000
  return { loop: durationMs < totalMs, totalMs }
}

/**
 * The part of a sound that plays, in ms from the start of the file: where the
 * office said it starts and ends (null: the file's own start or end), kept
 * inside the file. A part too short to hear plays the whole file.
 */
export const soundPart = (durationMs: number, startMs?: number | null, endMs?: number | null): { startMs: number; endMs: number } => {
  const start = Math.min(Math.max(startMs ?? 0, 0), durationMs)
  const end = Math.min(Math.max(endMs ?? durationMs, 0), durationMs)
  return end - start >= MIN_PART_MS ? { startMs: start, endMs: end } : { startMs: 0, endMs: durationMs }
}

type Part = { startMs: number; endMs: number }

/**
 * The part after one end of it is dragged to `ms`: on a tenth of a second,
 * inside the file, never closer than MIN_PART_MS to the other end. A sound
 * shorter than that can't be trimmed.
 */
export const movePart = (part: Part, durationMs: number, end: 'start' | 'end', ms: number): Part => {
  if (durationMs < MIN_PART_MS) return part
  const at = Math.round(ms / STEP_MS) * STEP_MS
  return end === 'start'
    ? { ...part, startMs: Math.min(Math.max(at, 0), part.endMs - MIN_PART_MS) }
    : { ...part, endMs: Math.max(Math.min(at, durationMs), part.startMs + MIN_PART_MS) }
}

/** What is stored for a part: null where it reaches the file's own start or end. */
export const partToSave = (part: Part, durationMs: number): { startMs: number | null; endMs: number | null } => ({
  startMs: part.startMs > 0 ? part.startMs : null,
  endMs: part.endMs < durationMs ? part.endMs : null,
})

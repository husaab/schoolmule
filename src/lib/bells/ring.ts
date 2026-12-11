// src/lib/bells/ring.ts
// How long a sound plays: both the web page and the app follow this.

/** The end of every ring fades, so a cut never clicks in the speakers. */
export const FADE_MS = 150
const MAX_ONCE_MS = 60_000

/** `ringSeconds` null plays the sound once (a minute at most); otherwise it repeats or is cut to fit. */
export const ringPlan = (durationMs: number, ringSeconds: number | null | undefined): { loop: boolean; totalMs: number } => {
  if (!ringSeconds) return { loop: false, totalMs: Math.min(durationMs, MAX_ONCE_MS) }
  const totalMs = ringSeconds * 1000
  return { loop: durationMs < totalMs, totalMs }
}

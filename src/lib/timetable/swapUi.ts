// Small rules behind the timetable screen: the free-timetable counter, the colours of the swap
// line, and picking two lessons to swap. Pure: the app copies this file (tw() reads the classes).

/** Free timetables a workspace gets. The backend counts them; this is only for the words. */
export const FREE_RUNS = 3

/** "2 of 3 free timetables left", or "Still 2 of 3 …" after a try that didn't count. */
export function runsLeftLabel(n: number, { still = false }: { still?: boolean } = {}): string {
  const left = Number.isFinite(n) ? Math.max(0, Math.min(FREE_RUNS, Math.floor(n))) : FREE_RUNS
  return `${still ? 'Still ' : ''}${left} of ${FREE_RUNS} free timetables left`
}

export type SwapTone = 'info' | 'ok' | 'warn' | 'error'

const TONES: Record<SwapTone, string> = {
  info: 'bg-slate-100 text-slate-900',
  ok: 'bg-cyan-50 text-cyan-800',
  warn: 'bg-amber-50 text-amber-900',
  error: 'bg-rose-50 text-rose-800',
}

/** The swap line's colours: quiet for a hint, cyan when it fits, amber for a Prefer, red when refused. */
export const toneStyle = (tone: SwapTone): string => TONES[tone] ?? TONES.info

export type PickEvent =
  | { type: 'pick'; key: string }
  | { type: 'drop'; from: string; to: string }
  | { type: 'cancel' }

export interface PickResult {
  /** The lesson waiting for its partner. */
  selected: string | null
  /** Two lessons to swap now. */
  swap: [string, string] | null
}

/**
 * Click (or Enter) one lesson, then another, to swap them; the same one again lets go; Escape
 * cancels. A drag dropped on another lesson swaps at once. While the last swap is being checked,
 * nothing new starts.
 */
export function nextPick(selected: string | null, event: PickEvent, { busy = false }: { busy?: boolean } = {}): PickResult {
  if (event.type === 'cancel') return { selected: null, swap: null }
  if (busy) return { selected, swap: null }
  if (event.type === 'drop') {
    return { selected: null, swap: event.from === event.to ? null : [event.from, event.to] }
  }
  if (selected === null) return { selected: event.key, swap: null }
  if (selected === event.key) return { selected: null, swap: null }
  return { selected: null, swap: [selected, event.key] }
}

/**
 * The swap line when a swap couldn't be checked (it was put back): a limit (a 429) or a read-only
 * school's refusal (`paused`) in its own words, anything else in the screen's plain words.
 */
export function uncheckedSwapText(out: { message: string; rateLimited?: true; paused?: true }, plain: string): string {
  return (out.rateLimited || out.paused) && out.message ? out.message : plain
}

/** What was on screen when a swap was sent for checking. Compared by identity. */
export interface SwapTicket {
  sessions: unknown
  /** The undo stack's depth right after the swap. */
  depth: number
  run: unknown
  option: number
}

/**
 * A swap check's reply belongs to the screen only if nothing moved since: the same lessons, the same
 * undo depth (so rolling back pops this swap and nothing else), the same run and option, and the
 * screen is still open. Otherwise the reply is dropped.
 */
export function replyApplies(sent: SwapTicket, now: SwapTicket & { live: boolean }): boolean {
  return now.live && now.sessions === sent.sessions && now.depth === sent.depth && now.run === sent.run && now.option === sent.option
}

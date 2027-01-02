// Saves hand-made changes to a timetable after a short pause. Only the last change of each
// timetable is sent (last write wins), and never two saves of the same timetable at once, so an
// older version can't land after a newer one. Pure: timers only, so the app copies this file.

export type SaveResult = { ok: true } | { ok: false; message: string }
export type SaveState = 'saving' | 'saved' | 'error'

export interface SaveQueue<T> {
  /** Remember the latest value for this timetable and save it after the pause. */
  push: (id: string, value: T) => void
  /** Save what is waiting now. */
  flush: () => Promise<void>
  /** Forget what is waiting (a save already sent still finishes). */
  cancel: () => void
  /** True while something is waiting or being saved. */
  pending: () => boolean
}

export interface SaveQueueOptions {
  delayMs?: number
  onState?: (state: SaveState, message?: string) => void
  /** Said when a save throws instead of answering. */
  errorMessage?: string
}

export function createSaveQueue<T>(
  save: (id: string, value: T) => Promise<SaveResult>,
  { delayMs = 800, onState, errorMessage }: SaveQueueOptions = {},
): SaveQueue<T> {
  const waiting = new Map<string, T>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let running: Promise<void> | null = null

  const stopTimer = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  const schedule = () => {
    stopTimer()
    timer = setTimeout(() => {
      timer = null
      void run()
    }, delayMs)
  }

  const saveOne = async (id: string, value: T): Promise<string | null> => {
    try {
      const out = await save(id, value)
      return out.ok ? null : out.message
    } catch {
      return errorMessage ?? ''
    }
  }

  const run = async (): Promise<void> => {
    // A change made while saving waits for this save, then goes next.
    if (running) return running
    if (waiting.size === 0) return
    const batch = [...waiting.entries()]
    waiting.clear()
    onState?.('saving')
    running = (async () => {
      const failures = (await Promise.all(batch.map(([id, value]) => saveOne(id, value)))).filter((m): m is string => m !== null)
      running = null
      if (failures.length) onState?.('error', failures.find(Boolean) || undefined)
      else if (waiting.size === 0) onState?.('saved')
      if (waiting.size > 0) schedule()
    })()
    return running
  }

  return {
    push: (id, value) => {
      waiting.set(id, value)
      if (!running) schedule()
    },
    flush: async () => {
      stopTimer()
      if (running) await running
      await run()
    },
    cancel: () => {
      stopTimer()
      waiting.clear()
    },
    pending: () => waiting.size > 0 || running !== null,
  }
}

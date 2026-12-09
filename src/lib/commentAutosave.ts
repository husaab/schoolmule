// src/lib/commentAutosave.ts
// Report card and progress report comments autosave (D17, controller ruling
// for T9). The autosaver (scoreAutosaver.ts createAutosaver) queues one entry
// per student, keyed by studentId; these helpers build that entry exactly as
// Save All always has (every field the teacher edited, else the saved value,
// omitted when nothing is saved), so the bulk endpoints receive the same
// payloads as before.

export const REPORT_CARD_FIELDS = ['workHabits', 'behavior', 'comment', 'commentDetails'] as const
export const PROGRESS_FIELDS = ['coreStandards', 'workHabit', 'behavior', 'comment'] as const

export interface FeedbackIds {
  studentId: string
  classId: string
  term: string
}

export type FeedbackEntry<F extends string> = FeedbackIds & Partial<Record<F, string>>

/** One student's saved comment entry; a field with nothing saved is omitted (undefined). */
export function feedbackEntry<F extends string>(
  ids: FeedbackIds,
  fields: readonly F[],
  saved: Partial<Record<F, string | null>> | undefined,
): FeedbackEntry<F> {
  const entry = { ...ids } as FeedbackEntry<F>
  for (const field of fields) {
    ;(entry as Record<string, unknown>)[field] = saved?.[field] ?? undefined
  }
  return entry
}

/** The entry with one field set to what the teacher typed or picked ('' when emptied). */
export function withFeedbackField<F extends string>(entry: FeedbackEntry<F>, field: NoInfer<F>, value: string): FeedbackEntry<F> {
  return { ...entry, [field]: value }
}

/**
 * One field changed for one student: the entry to queue, built on what is
 * typed and not yet saved, else on the saved entry. Null when nothing may be
 * queued: a class without a term, or saved comments that failed to load (the
 * upsert nulls every field it is not sent, so an entry built on nothing would
 * erase the student's saved comments).
 */
export function commentChange<F extends string>(
  state: { term: string; savedLoaded: boolean; saved: FeedbackEntry<F>; local: FeedbackEntry<F> | null },
  field: NoInfer<F>,
  value: string,
): { entry: FeedbackEntry<F>; saved: FeedbackEntry<F> } | null {
  if (!state.term || !state.savedLoaded) return null
  return { entry: withFeedbackField(state.local ?? state.saved, field, value), saved: state.saved }
}

/** Same text in every field ('' and nothing saved are both empty): typing back to the saved entry sends nothing. */
export const sameFeedback =
  <F extends string>(fields: readonly F[]) =>
  (a: FeedbackEntry<F>, b: FeedbackEntry<F>): boolean =>
    fields.every((f) => (a[f] ?? '') === (b[f] ?? ''))

/**
 * A progress entry held back because the school requires every field and
 * only some are filled in (lib/commentRules.ts heldForIncomplete), with the
 * saved entry it was built on so it can be queued as usual once it is whole.
 */
export interface HeldEntry<F extends string> {
  entry: FeedbackEntry<F>
  saved: FeedbackEntry<F>
}

/**
 * The held entries of every autosaver, by its key and then by student. Held
 * entries are not queued, so a row being filled in is "not saved yet", never
 * a failed save. Each key's map is replaced on every change (a stable
 * snapshot for useSyncExternalStore).
 */
export interface HeldStore<V> {
  get(key: string): ReadonlyMap<string, V>
  hold(key: string, studentId: string, value: V): void
  /** Forget one student's held entry; returns it, if there was one. */
  release(key: string, studentId: string): V | undefined
  /** Forget every held entry of the key. */
  clear(key: string): void
  /** Anything held under any key. */
  any(): boolean
  subscribe(key: string, listener: () => void): () => void
}

export function createHeldStore<V>(): HeldStore<V> {
  const EMPTY: ReadonlyMap<string, V> = new Map()
  const byKey = new Map<string, ReadonlyMap<string, V>>()
  const listeners = new Map<string, Set<() => void>>()
  const set = (key: string, next: ReadonlyMap<string, V>) => {
    if (next.size) byKey.set(key, next)
    else byKey.delete(key)
    listeners.get(key)?.forEach((l) => l())
  }
  const get = (key: string) => byKey.get(key) ?? EMPTY
  return {
    get,
    hold(key, studentId, value) {
      set(key, new Map(get(key)).set(studentId, value))
    },
    release(key, studentId) {
      const current = get(key)
      if (!current.has(studentId)) return undefined
      const value = current.get(studentId)
      const next = new Map(current)
      next.delete(studentId)
      set(key, next)
      return value
    },
    clear(key) {
      if (get(key).size) set(key, EMPTY)
    },
    any: () => byKey.size > 0,
    subscribe(key, listener) {
      let forKey = listeners.get(key)
      if (!forKey) listeners.set(key, (forKey = new Set()))
      forKey.add(listener)
      return () => {
        forKey.delete(listener)
      }
    },
  }
}

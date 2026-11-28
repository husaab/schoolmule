// src/hooks/useCommentAutosave.ts
// Report card and progress report comments autosave (D17, controller ruling
// for T9): what the teacher types or picks for a student is saved a second
// after they stop, at once when they leave the field, and on every way out
// of the page (sub-tab, class tab, sidebar link, page hide), through the same
// bulk endpoints and payloads Save All uses. Latest wins per student; a
// failed save keeps the text and the Saved pill offers Retry. Save All stays
// as a manual flush.
//
// The school's comment rules (lib/commentRules.ts) apply here too. A comment
// over the maximum words is held back, not sent: it counts as not saved until
// the teacher shortens it, while the rest of the batch saves. A comment that
// is still the saved one is never held (it was saved before the limit), so a
// rating beside it still saves. And a save the
// server refuses because the comments were locked meanwhile tells the page
// (onLocked), so it can show the lock instead of a Retry that can't succeed.
//
// Progress reports whose school requires every field: an entry with only some
// of its fields filled in is held here, not queued (heldKeys). It is "not
// saved yet" rather than a failed save, so picking ratings one at a time never
// shows an error; it queues as usual once every field is in, or every field is
// cleared. Held entries last the session like the queue, and closing or
// reloading the tab while any are held asks first. A save the server refuses
// as incomplete (the rules hadn't loaded yet) reads the rules again (onLocked).
'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { createAutosaver, PartialSaveError, type Autosaver, type SaveOptions } from '@/lib/scoreAutosaver'
import { statusOf } from '@/lib/scoreAutosaveQueue'
import {
  PROGRESS_FIELDS,
  REPORT_CARD_FIELDS,
  createHeldStore,
  sameFeedback,
  type FeedbackEntry,
  type HeldEntry,
} from '@/lib/commentAutosave'
import {
  COMMENTS_LOCKED,
  FEEDBACK_INCOMPLETE,
  countWords,
  heldForLength,
  progressIncomplete,
  type ProgressEntry,
} from '@/lib/commentRules'
import { isApiError } from '@/services/apiClient'
import { upsertBulkReportCardFeedback } from '@/services/reportCardService'
import { upsertBulkProgressReportFeedback } from '@/services/progressReportService'
import type { ReportCardFeedbackPayload } from '@/services/types/reportCard'
import type { BulkProgressReportFeedbackPayload } from '@/services/progressReportService'
import { useUserStore } from '@/store/useUserStore'
import { autosaverFor, useBoundAutosaver, warnBeforeLeaving } from './autosaverBinding'
import type { AutosaveStatus } from './useScoreAutosave'

export type CommentKind = 'report' | 'progress'
export type CommentFieldOf<K extends CommentKind> = K extends 'report'
  ? (typeof REPORT_CARD_FIELDS)[number]
  : (typeof PROGRESS_FIELDS)[number]

export const COMMENT_DEBOUNCE_MS = 1000

type AnyEntry = FeedbackEntry<string>

const FIELDS: Record<CommentKind, readonly string[]> = { report: REPORT_CARD_FIELDS, progress: PROGRESS_FIELDS }

// The bulk endpoints are all-or-nothing transactions, so a batch either
// saved every student or none.
const SAVE: Record<CommentKind, (entries: AnyEntry[], opts: SaveOptions) => Promise<unknown>> = {
  report: async (entries, opts) => {
    const res = await upsertBulkReportCardFeedback(entries as unknown as ReportCardFeedbackPayload[], opts)
    if (res.status !== 'success') throw new Error(res.message || "The comments didn't save")
    return res
  },
  progress: async (entries, opts) => {
    const res = await upsertBulkProgressReportFeedback(entries as unknown as BulkProgressReportFeedbackPayload[], opts)
    if (res.status !== 'success') throw new Error(res.message || "The comments didn't save")
    return res
  },
}

// What each autosaver works under, by its key. The autosaver outlives the
// component that created it (a save that fails after the teacher left is
// still there when they come back), so its save reads the latest rules from
// here rather than from a render.
interface AutosaveRules {
  maxWords: number | null
  /** Progress reports: hold an entry until every field is filled in. */
  requireComplete: boolean
  /** A goals-and-comment class: its rating and the comment are every field. */
  commentsOnly: boolean
  /** A save was refused under rules the page doesn't have yet (locked, incomplete): read them again. */
  onLocked?: () => void
}
const rulesByKey = new Map<string, AutosaveRules>()
// Each student's entry as saved, by autosaver key: noted whenever an entry
// is queued (the page hands over the saved entry) and whenever one saves.
const savedEntriesByKey = new Map<string, Map<string, AnyEntry>>()
const savedEntriesOf = (key: string): Map<string, AnyEntry> => {
  let saved = savedEntriesByKey.get(key)
  if (!saved) savedEntriesByKey.set(key, (saved = new Map()))
  return saved
}

const held = createHeldStore<HeldEntry<string>>()
const NOTHING_HELD: ReadonlyMap<string, HeldEntry<string>> = new Map()

/** The school requires every field and this progress entry has only some. */
const isHeld = (key: string, kind: CommentKind, entry: AnyEntry): boolean => {
  const rules = rulesByKey.get(key)
  return kind === 'progress' && Boolean(rules?.requireComplete) && progressIncomplete(entry as ProgressEntry, rules?.commentsOnly ?? false)
}

// Closing or reloading the tab loses held entries (in-app navigation keeps
// them), so it asks first while any are held. Added once, on the first hold.
const HELD_LEAVE_WARNING = "Some progress report feedback isn't saved: it needs every field filled in. Leave anyway?"
let warnsOnLeave = false
const warnOnLeave = () => {
  if (warnsOnLeave) return
  warnsOnLeave = true
  warnBeforeLeaving(() => held.any(), HELD_LEAVE_WARNING)
}

const hold = (key: string, studentId: string, value: HeldEntry<string>) => {
  held.hold(key, studentId, value)
  warnOnLeave()
}

/**
 * The rules changed (or loaded): held entries they now let through are
 * queued, and entries queued or failed before the rules said to hold them
 * come out of the queue and are held.
 */
function applyHoldRules(key: string, kind: CommentKind, autosaver: Autosaver<AnyEntry, unknown>) {
  for (const [studentId, { entry, saved }] of held.get(key)) {
    if (isHeld(key, kind, entry)) continue
    held.release(key, studentId)
    autosaver.queue(studentId, entry, saved)
  }
  const { pending, failed } = autosaver.getState()
  const queued: [string, AnyEntry][] = [
    ...Object.entries(pending),
    ...Object.entries(failed).map(([studentId, f]): [string, AnyEntry] => [studentId, f.value]),
  ]
  for (const [studentId, entry] of queued) {
    const saved = savedEntriesOf(key).get(studentId)
    if (!saved || !isHeld(key, kind, entry)) continue
    autosaver.drop(studentId)
    hold(key, studentId, { entry, saved })
  }
}

/** Sends a batch, holding back the comments over the maximum words. */
async function saveWithinRules(key: string, kind: CommentKind, batch: [string, AnyEntry][], opts: SaveOptions): Promise<unknown> {
  const rules = rulesByKey.get(key)
  const savedEntries = savedEntriesOf(key)
  const tooLong = batch.filter(([studentId, entry]) =>
    heldForLength(entry.comment, savedEntries.get(studentId)?.comment, { maxWords: rules?.maxWords ?? null }),
  )
  const sendable = tooLong.length ? batch.filter((pair) => !tooLong.includes(pair)) : batch
  let res: unknown = null
  if (sendable.length) {
    try {
      res = await SAVE[kind](sendable.map(([, entry]) => entry), opts)
    } catch (err) {
      if (isApiError(err) && (err.code === COMMENTS_LOCKED || err.code === FEEDBACK_INCOMPLETE)) rulesByKey.get(key)?.onLocked?.()
      throw err
    }
    for (const [studentId, entry] of sendable) savedEntries.set(studentId, entry)
  }
  if (tooLong.length) {
    const max = rules?.maxWords ?? 0
    const longest = Math.max(...tooLong.map(([, entry]) => countWords(entry.comment)))
    throw new PartialSaveError(
      tooLong.map(([studentId]) => studentId),
      `Over the limit of ${max} words (${longest}). Shorten the comment to save it.`,
      sendable.length ? { res } : undefined,
    )
  }
  return res
}

export interface CommentAutosave<F extends string> {
  status: AutosaveStatus
  /** The teacher changed a student's entry; `saved` is the entry as saved, so typing back to it sends nothing. */
  queue: (studentId: string, entry: FeedbackEntry<F>, saved: FeedbackEntry<F>) => void
  flush: (opts?: SaveOptions) => Promise<void>
  retry: () => Promise<void>
  /** Forget every entry that didn't save (the pill's Discard). */
  discard: () => void
  /** The student's entry not yet confirmed by the server (held, pending, in flight or failed), else null. */
  entryFor: (studentId: string) => FeedbackEntry<F> | null
  failedKeys: Set<string>
  /** Whether anything failed to save, read now (not from the last render): after `await flush()`. */
  hasFailures: () => boolean
  /** Students whose comments are not saved yet. */
  unsavedCount: number
  /** Progress reports: students held back until every field is filled in. */
  heldKeys: ReadonlySet<string>
  /** Forget every held entry (the pill's Discard): the saved values come back. */
  discardHeld: () => void
  /** Forget one student's held entry (their feedback was saved another way). */
  releaseHeld: (studentId: string) => void
}

export function useCommentAutosave<K extends CommentKind>({
  classId,
  kind,
  onSaved,
  maxWords,
  requireComplete,
  commentsOnly,
  onLocked,
}: {
  classId: string
  kind: K
  /** The entries the server just saved, to fold into the page's saved comments. */
  onSaved?: (entries: FeedbackEntry<CommentFieldOf<K>>[]) => void
  /** The school's maximum words for a comment (null for none). Leave out to keep what the autosaver already has. */
  maxWords?: number | null
  /** Progress reports: the school requires every field. Leave out to keep what the autosaver already has. */
  requireComplete?: boolean
  /** Progress reports: a goals-and-comment class. Leave out to keep what the autosaver already has. */
  commentsOnly?: boolean
  /** A save was refused because the comments are locked (or incomplete): read the rules again. */
  onLocked?: () => void
}): CommentAutosave<CommentFieldOf<K>> {
  type F = CommentFieldOf<K>
  const userId = useUserStore((s) => s.user.id) ?? ''
  const key = `${userId}|${classId}|comments-${kind}`
  const autosaver = useMemo(
    () =>
      autosaverFor(
        key,
        () =>
          createAutosaver<AnyEntry, unknown>({
            save: (batch, opts) => saveWithinRules(key, kind, batch, opts),
            same: sameFeedback(FIELDS[kind]),
            debounceMs: COMMENT_DEBOUNCE_MS,
          }),
        (count) =>
          `Comments for ${count} student${count === 1 ? '' : 's'} didn't save. Open the class's Grades tab to retry.`,
      ),
    [key, kind],
  )
  useEffect(() => {
    if (maxWords === undefined && requireComplete === undefined && commentsOnly === undefined && onLocked === undefined) return
    const current = rulesByKey.get(key)
    rulesByKey.set(key, {
      maxWords: maxWords === undefined ? (current?.maxWords ?? null) : maxWords,
      requireComplete: requireComplete ?? current?.requireComplete ?? false,
      commentsOnly: commentsOnly ?? current?.commentsOnly ?? false,
      onLocked: onLocked ?? current?.onLocked,
    })
    applyHoldRules(key, kind, autosaver)
  }, [key, kind, autosaver, maxWords, requireComplete, commentsOnly, onLocked])
  const state = useBoundAutosaver(
    autosaver,
    onSaved ? (_res, batch) => onSaved(batch.map(([, entry]) => entry as FeedbackEntry<F>)) : undefined,
  )
  const heldEntries = useSyncExternalStore(
    useCallback((listener: () => void) => held.subscribe(key, listener), [key]),
    () => held.get(key),
    () => NOTHING_HELD,
  )

  const queue = useCallback(
    (studentId: string, entry: FeedbackEntry<F>, saved: FeedbackEntry<F>) => {
      const value = entry as AnyEntry
      const savedValue = saved as AnyEntry
      savedEntriesOf(key).set(studentId, savedValue)
      // Only some fields filled in, and not what is saved: hold it rather than send it.
      if (!sameFeedback(FIELDS[kind])(value, savedValue) && isHeld(key, kind, value)) {
        autosaver.drop(studentId)
        hold(key, studentId, { entry: value, saved: savedValue })
        return
      }
      held.release(key, studentId)
      autosaver.queue(studentId, value, savedValue)
    },
    [autosaver, key, kind],
  )
  const flush = useCallback((opts?: SaveOptions) => autosaver.flush(opts), [autosaver])
  const retry = useCallback(() => autosaver.retry(), [autosaver])
  const discard = useCallback(() => autosaver.discard(), [autosaver])
  const entryFor = useCallback(
    (studentId: string): FeedbackEntry<F> | null => {
      const local =
        heldEntries.get(studentId)?.entry ?? state.pending[studentId] ?? state.inFlight[studentId] ?? state.failed[studentId]?.value
      return (local as FeedbackEntry<F> | undefined) ?? null
    },
    [state, heldEntries],
  )
  const failedKeys = useMemo(() => new Set(Object.keys(state.failed)), [state.failed])
  const heldKeys = useMemo(() => new Set(heldEntries.keys()), [heldEntries])
  const hasFailures = useCallback(() => Object.keys(autosaver.getState().failed).length > 0, [autosaver])
  const unsavedCount = new Set([...Object.keys(state.pending), ...Object.keys(state.inFlight), ...failedKeys, ...heldKeys]).size
  const discardHeld = useCallback(() => held.clear(key), [key])
  const releaseHeld = useCallback((studentId: string) => void held.release(key, studentId), [key])

  return {
    status: statusOf(state),
    queue,
    flush,
    retry,
    discard,
    entryFor,
    failedKeys,
    hasFailures,
    unsavedCount,
    heldKeys,
    discardHeld,
    releaseHeld,
  }
}

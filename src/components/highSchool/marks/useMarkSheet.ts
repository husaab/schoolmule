'use client'
// One class's mark sheet: read, saved as the teacher types (the app's own
// autosaver, one per class and period), submitted, returned and locked. Every
// answer is the whole sheet, so the gradebook's mark and what is missing stay
// current without reading it again.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createAutosaver, PartialSaveError } from '@/lib/scoreAutosaver'
import { statusOf } from '@/lib/scoreAutosaveQueue'
import { entryInput, entryOf, markProblem, sameEntry, type MarkEntry } from '@/lib/courseMarks'
import { autosaverFor, useBoundAutosaver } from '@/hooks/autosaverBinding'
import { isApiError } from '@/services/apiClient'
import { getMarkSheet, saveMarks } from '@/services/highSchoolService'
import type { MarkEntryInput, MarkSheet, MarkSheetStudent } from '@/services/types/highSchool'
import { useUserStore } from '@/store/useUserStore'
import { wordsOf } from '../words'

export function useMarkSheet(classId: string, periodId: string) {
  const userId = useUserStore((s) => s.user.id) ?? ''
  const [loaded, setLoaded] = useState<{ key: string; sheet: MarkSheet | null; error: string | null } | null>(null)
  const key = `${userId}|${classId}|${periodId}|course-marks`

  const load = useCallback(() => getMarkSheet(classId, periodId).then(
    (sheet) => setLoaded({ key, sheet, error: null }),
    (err: unknown) => setLoaded((was) => ({ key, sheet: was?.key === key ? was.sheet : null, error: wordsOf(err, "The marks couldn't be loaded.") })),
  ), [classId, periodId, key])
  useEffect(() => { void load() }, [load])
  const setSheet = useCallback((sheet: MarkSheet) => setLoaded({ key, sheet, error: null }), [key])

  const send = useCallback(async (students: MarkEntryInput[], opts: { keepalive?: boolean }): Promise<MarkSheet> => {
    try {
      return await saveMarks(classId, periodId, students, opts)
    } catch (err) {
      if (!isApiError(err) || err.status !== 409) throw err
      // The sheet changed while they typed: submitted, locked, or somebody left the class. Show it as it is now.
      const now = await getMarkSheet(classId, periodId)
      setSheet(now)
      const here = students.filter((e) => now.students.some((s) => s.attemptId === e.attemptId))
      if (here.length === students.length) throw err
      return here.length ? saveMarks(classId, periodId, here, opts) : now
    }
  }, [classId, periodId, setSheet])

  const autosaver = useMemo(() => autosaverFor(
    key,
    () => createAutosaver<MarkEntry, MarkSheet | null>({
      save: async (batch, opts) => {
        // A mark that can't be one waits for the teacher; the rest of the batch saves.
        const wrong = batch.filter(([, e]) => markProblem(e.mark))
        const good = batch.filter(([, e]) => !markProblem(e.mark))
        const sheet = good.length ? await send(good.map(([attemptId, e]) => entryInput(attemptId, e)), opts) : null
        if (wrong.length) throw new PartialSaveError(wrong.map(([attemptId]) => attemptId), 'A mark is a whole number from 0 to 100, or I.', sheet ? { res: sheet } : undefined)
        return sheet
      },
      same: sameEntry,
      debounceMs: 800,
    }),
    (count) => `Marks for ${count} student${count === 1 ? '' : 's'} didn't save. Open the class's marks to try again.`,
  ), [key, send])
  const state = useBoundAutosaver(autosaver, (sheet) => { if (sheet) setSheet(sheet) })

  const sheet = loaded?.key === key ? loaded.sheet : null
  /** What the teacher sees: their own words until the server has them. */
  const entryFor = (s: MarkSheetStudent): MarkEntry => state.pending[s.attemptId] ?? state.inFlight[s.attemptId] ?? state.failed[s.attemptId]?.value ?? entryOf(s)
  return {
    sheet, setSheet, load,
    error: loaded?.key === key ? loaded.error : null,
    entryFor,
    change: (s: MarkSheetStudent, patch: Partial<MarkEntry>) => autosaver.queue(s.attemptId, { ...entryFor(s), ...patch }, entryOf(s)),
    failureOf: (attemptId: string) => state.failed[attemptId]?.message ?? null,
    status: statusOf(state),
    failed: Object.entries(state.failed).map(([attemptId, f]) => ({ attemptId, message: f.message })),
    retry: () => autosaver.retry(),
    discard: () => autosaver.discard(),
    /** True once everything typed is with the server. */
    saveAll: async () => { await autosaver.flush(); return Object.keys(autosaver.getState().failed).length === 0 },
  }
}

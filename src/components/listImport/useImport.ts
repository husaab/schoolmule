'use client'

// One import, from what was read to what came in, whatever draws it: its page
// (ImportFlow) and the dialog over another page (ImportDialog). Where it is
// comes from the server's status; only the check itself is asked again.

import { useCallback, useEffect, useRef, useState } from 'react'
import { checkChanges, checkIsOld, failureText, leftOutCount, unreadBySheet } from '@/lib/listImport'
import { checkSaved, endedBy, type Ended } from '@/lib/listImportSaves'
import { isApiError } from '@/services/apiClient'
import { applyBatch, checkBatch, getBatch } from '@/services/listImportService'
import type { ImportBatch, ImportCheck, UndoneResult } from '@/services/types/listImport'
import type { UndoOutcome } from './requests'
import { useSheetEdits } from './useSheetEdits'

/** The batch on the screen, and the same one to read at once from a call that is still running. */
function useBatch(found: ImportBatch | null) {
  const [batch, setBatch] = useState(found)
  const latest = useRef(found)
  // As it was when it was opened.
  const [opened, setOpened] = useState(found)
  const showBatch = useCallback((next: (batch: ImportBatch) => ImportBatch) => {
    if (!latest.current) return
    latest.current = next(latest.current)
    setBatch(latest.current)
  }, [])
  const openBatch = useCallback((now: ImportBatch) => {
    latest.current = now
    setBatch(now)
    setOpened((first) => first ?? now)
  }, [])
  return { batch, latest, opened, showBatch, openBatch }
}

/** @param found the batch, when it was just read; otherwise it is asked for */
export function useImport(batchId: string, found: ImportBatch | null = null) {
  const { batch, latest, opened, showBatch, openBatch } = useBatch(found)
  // 'gone': it wasn't here when it was opened. Ended: it was, and there is nothing left to do with it.
  const [missing, setMissing] = useState<'gone' | 'failed' | Ended | null>(null)
  const [check, setCheck] = useState<ImportCheck | null>(null)
  // Why the server won't bring the lists in on this check any more.
  const [outdated, setOutdated] = useState<string | null>(null)
  const [changes, setChanges] = useState<string[] | null>(null)
  const [busy, setBusy] = useState<'check' | 'apply' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Something was changed on this visit, so the title row says whether it is saved.
  const [touched, setTouched] = useState(false)
  // Moved between steps on this visit, so the new step's heading takes the keyboard.
  const [moved, setMoved] = useState(false)
  // What the last check said about each sheet's unread rows, for its card, until the sheet is changed.
  const [unread, setUnread] = useState<Record<string, string>>({})
  const [nothingUndone, setNothingUndone] = useState<UndoneResult | null>(null)
  // The lists may be in: they were sent, and the answer never came.
  const [inDoubt, setInDoubt] = useState(false)

  const load = useCallback(() => getBatch(batchId).then(
    (now) => { openBatch(now); setMissing(null) },
    (err) => setMissing(endedBy(err) ? 'gone' : 'failed'),
  ), [batchId, openBatch])
  const given = found !== null
  useEffect(() => { if (!given) void load() }, [given, load])

  const saved = useSheetEdits({ batchId, showBatch, onEnded: (how) => end(how) })
  const end = (how: Ended) => {
    saved.cancel()
    setMissing(how)
  }
  const edits: typeof saved = {
    ...saved,
    change: (sheetId, patch) => {
      setTouched(true)
      setError(null)
      setUnread((notes) => ({ ...notes, [sheetId]: '' }))
      saved.change(sheetId, patch)
    },
  }

  /** Where the import stands on the server; null when it can't be reached. One that is over ends the page. */
  const lookAgain = async (): Promise<ImportBatch | 'over' | null> => {
    try {
      return await getBatch(batchId)
    } catch (err) {
      const how = endedBy(err)
      if (how) end(how)
      return how ? 'over' : null
    }
  }

  /** A call failed. It may have gone through though the answer never came, or the import was finished in another tab. -> whether we know how it stands */
  const lookInto = async (err: unknown, fallback: string, cantTell: string): Promise<boolean> => {
    if (endedBy(err) === 'expired') {
      end('expired')
      return true
    }
    // It has waited a minute already: say so, rather than ask the same server again first.
    if (isApiError(err) && err.code === 'TIMEOUT') {
      setError(err.message)
      return false
    }
    const now = await lookAgain()
    if (now === 'over') return true
    if (now && now.status !== 'draft') {
      setMoved(true)
      openBatch(now)
    } else {
      setError(now ? failureText(err, fallback) : cantTell)
    }
    return now !== null
  }

  const runCheck = async () => {
    setBusy('check')
    setError(null)
    try {
      if (check) {
        // Asked again: the lists may be what changed, in another tab.
        const now = await getBatch(batchId)
        openBatch(now)
        if (now.status !== 'draft') return
      }
      const result = await checkSaved({
        flush: () => edits.flush(),
        hasFailures: edits.hasFailures,
        refusals: edits.refusals,
        sheets: () => latest.current?.sheets ?? [],
        check: () => checkBatch(batchId),
      })
      if (result.outcome === 'checked') {
        setChanges(check && checkChanges(check, result.check))
        setCheck(result.check)
        setUnread(unreadBySheet(result.check.problems))
        setOutdated(null)
        setMoved(true)
      } else if (result.outcome === 'unsaved') setError('Your last change didn’t save. Press Retry at the top, then check again.')
      else if (result.outcome === 'refused') setError('Your last change couldn’t be made, so we put it back. Look it over, then check again.')
      else setError('Something changed while we were checking. Check again.')
    } catch (err) {
      const failed = 'The lists couldn’t be checked. Try again in a minute.'
      await lookInto(err, failed, failed)
    } finally {
      setBusy(null)
    }
  }

  const apply = async () => {
    if (!check) return
    setBusy('apply')
    setError(null)
    try {
      const { counts, linkedParents, invitesPending } = await applyBatch(batchId, check.checkToken)
      const created = { students: counts.students.created, staff: counts.staff.created, parents: counts.parents.created, classes: counts.classes.created }
      // It keeps more of what the check said than the check itself listed.
      const now = await getBatch(batchId).catch(() => null)
      setMoved(true)
      if (now && now.status !== 'draft') return openBatch(now)
      const [stayedOut, cameIn] = [false, true].map((comesIn) => check.problems.filter((p) => p.rowComesIn === comesIn))
      showBatch((b) => ({
        ...b,
        status: 'applied',
        appliedAt: new Date().toISOString(),
        invitesPending,
        summary: { ...b.summary, created, linkedParents, leftOut: { rows: leftOutCount(check), problems: stayedOut }, makeSure: cameIn, problemCounts: check.problemCounts },
      }))
    } catch (err) {
      const why = checkIsOld(err)
      if (why) setOutdated(why)
      else setInDoubt(!(await lookInto(err, 'Nothing was brought in. Try again in a minute.', 'We lost the connection, so we can’t tell if your lists came in. Refresh this page to see.')))
    } finally {
      setBusy(null)
    }
  }

  const backToFound = () => {
    setCheck(null)
    setChanges(null)
    setOutdated(null)
    setError(null)
    setMoved(true)
  }

  /** What an undo came to, on the screen. */
  const afterUndo = ({ undone, result }: UndoOutcome) => {
    setNothingUndone(undone ? null : result)
    if (!undone) return
    setMoved(true)
    showBatch((b) => ({ ...b, status: 'undone', undoneAt: new Date().toISOString(), undone: result ?? undefined }))
  }

  return {
    batch,
    /** By sheet, the row its headings were in when this was opened. */
    headingsFoundIn: Object.fromEntries((opened ?? batch)?.sheets.map((s) => [s.sheetId, s.headerRow]) ?? []) as Record<string, number | undefined>,
    missing,
    retryLoad: () => { setMissing(null); void load() },
    check, changes, outdated, unread, busy, error, touched, moved, nothingUndone, inDoubt,
    edits, runCheck, apply, backToFound, afterUndo,
    invited: (invitesPending: number) => showBatch((b) => ({ ...b, invitesPending })),
  }
}

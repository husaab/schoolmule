'use client'

// One import, from what was dropped to what came in: What we found, Check,
// Done, on one page. Where it is comes from the server's status, so a refresh
// or a link opens it at the right step; only the check itself is asked again.

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeftIcon, ArrowUturnLeftIcon, DocumentMagnifyingGlassIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import SaveStatusPill from '@/components/classroom/SaveStatusPill'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import Stepper from '@/components/shared/Stepper'
import PageHeader, { PAGE_BODY, headerBack, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { IMPORT_PATH, checkChanges, failureText, leftOutCount, rowCounts, summaryLine, unreadBySheet } from '@/lib/listImport'
import { checkSaved, endedBy, type Ended } from '@/lib/listImportSaves'
import { isApiError } from '@/services/apiClient'
import { applyBatch, checkBatch, getBatch } from '@/services/listImportService'
import type { ImportBatch, ImportCheck, UndoneResult } from '@/services/types/listImport'
import CheckStep from './CheckStep'
import DoneStep from './DoneStep'
import FoundStep from './FoundStep'
import StepTitle from './StepTitle'
import UndoneNote from './UndoneNote'
import YearWarning from './YearWarning'
import { discardRequest, undoRequest } from './requests'
import { useSheetEdits } from './useSheetEdits'

const STEPS = ['What we found', 'Check', 'Done']

const Back = () => (
  <Link href={IMPORT_PATH} className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> Your imports</Link>
)
const again = <Link href={IMPORT_PATH} className={headerPrimary}>Bring in your lists</Link>

/** The batch on the page, and the same one to read at once from a call that is still running. */
function useBatch() {
  const [batch, setBatch] = useState<ImportBatch | null>(null)
  const latest = useRef<ImportBatch | null>(null)
  // As it was when the page opened.
  const [opened, setOpened] = useState<ImportBatch | null>(null)
  const showBatch = useCallback((next: (batch: ImportBatch) => ImportBatch) => {
    if (!latest.current) return
    latest.current = next(latest.current)
    setBatch(latest.current)
  }, [])
  const openBatch = useCallback((found: ImportBatch) => {
    latest.current = found
    setBatch(found)
    setOpened((first) => first ?? found)
  }, [])
  return { batch, latest, opened, showBatch, openBatch }
}

export default function ImportFlow({ batchId }: { batchId: string }) {
  const router = useRouter()
  const { batch, latest, opened, showBatch, openBatch } = useBatch()
  // 'gone': it wasn't here when the page opened. Ended: it was, and there is nothing left to do with it.
  const [missing, setMissing] = useState<'gone' | 'failed' | Ended | null>(null)
  const [check, setCheck] = useState<ImportCheck | null>(null)
  // The server won't bring the lists in on this check any more.
  const [outdated, setOutdated] = useState(false)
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
  const [asking, setAsking] = useState<ConfirmRequest | null>(null)

  const load = useCallback(() => getBatch(batchId).then(
    (found) => { openBatch(found); setMissing(null) },
    (err) => setMissing(endedBy(err) ? 'gone' : 'failed'),
  ), [batchId, openBatch])
  useEffect(() => { void load() }, [load])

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

  /** A call failed. It may have gone through though the answer never came, or the import was finished in another tab. */
  const lookInto = async (err: unknown, fallback: string, cantTell: string) => {
    if (endedBy(err) === 'expired') return end('expired')
    // It has waited a minute already: say so, rather than ask the same server again first.
    if (isApiError(err) && err.code === 'TIMEOUT') return setError(err.message)
    const now = await lookAgain()
    if (now === 'over') return
    if (now && now.status !== 'draft') {
      setMoved(true)
      openBatch(now)
    } else {
      setError(now ? failureText(err, fallback) : cantTell)
    }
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
        setOutdated(false)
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
      const { counts, invitesPending } = await applyBatch(batchId, check.checkToken)
      const created = { students: counts.students.created, staff: counts.staff.created, classes: counts.classes.created }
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
        summary: { ...b.summary, created, leftOut: { rows: leftOutCount(check), problems: stayedOut }, makeSure: cameIn, problemCounts: check.problemCounts },
      }))
    } catch (err) {
      if (isApiError(err) && (err.code === 'CHECK_AGAIN' || err.code === 'NOT_READY')) setOutdated(true)
      else await lookInto(err, 'Nothing was brought in. Try again in a minute.', 'We lost the connection, so we can’t tell if your lists came in. Refresh this page to see.')
    } finally {
      setBusy(null)
    }
  }

  const backToFound = () => {
    setCheck(null)
    setChanges(null)
    setOutdated(false)
    setError(null)
    setMoved(true)
  }

  if (!batch || missing) {
    return (
      <>
        <PageHeader title="Bring in your lists" back={<Back />} />
        <div className={PAGE_BODY}>
          {missing === 'removed' || missing === 'expired' ? (
            <EmptyState icon={DocumentMagnifyingGlassIcon} title="This import is no longer here" description="Unfinished lists are kept for 30 days." action={again} />
          ) : missing === 'gone' ? (
            <EmptyState icon={DocumentMagnifyingGlassIcon} title="This import isn’t available" description="It may have been thrown away, or bringing in lists may be switched off for your school." action={again} />
          ) : missing === 'failed' ? (
            <EmptyState
              icon={ExclamationTriangleIcon}
              title="This import didn’t load"
              action={<button type="button" onClick={() => { setMissing(null); void load() }} className={headerButton}>Try again</button>}
            />
          ) : (
            <div role="status" aria-label="Loading" className="py-16"><Spinner /></div>
          )}
        </div>
      </>
    )
  }

  const draft = batch.status === 'draft'
  const headingsFoundIn = Object.fromEntries((opened ?? batch).sheets.map((s) => [s.sheetId, s.headerRow]))
  // The year it was dropped into, whatever the menu shows now.
  const year = batch.schoolYear ?? null
  const askDiscard = () => setAsking(discardRequest(batch, () => {
    edits.cancel()
    router.push(IMPORT_PATH)
  }))
  const askUndo = () => setAsking(undoRequest(batch, ({ undone, result }) => {
    setNothingUndone(undone ? null : result)
    if (!undone) return
    setMoved(true)
    showBatch((b) => ({ ...b, status: 'undone', undoneAt: new Date().toISOString(), undone: result ?? undefined }))
  }))

  return (
    <>
      <PageHeader
        title="Bring in your lists"
        meta={[draft && summaryLine(rowCounts(batch.sheets)), year && `${year.label} school year`].filter(Boolean).join(' · ')}
        back={<Back />}
        actions={draft && (
          <>
            {touched && !check && <SaveStatusPill status={edits.status} onRetry={() => void edits.retry()} className="mr-1" />}
            <button type="button" disabled={busy !== null} onClick={askDiscard} className={headerButton}>Throw away</button>
          </>
        )}
      />
      <div className={`${PAGE_BODY} max-w-5xl`}>
        {(draft || batch.status === 'applied') && (
          <div className="mb-6 max-w-lg"><Stepper steps={STEPS} at={draft ? (check ? 1 : 0) : 2} /></div>
        )}
        {draft && <YearWarning year={year} otherwise="If that isn’t what you want, throw these files away, choose the year at the top of the menu and drop them in again." />}
        {batch.status === 'applied' ? (
          <DoneStep
            batch={batch}
            justNow={moved}
            nothingUndone={nothingUndone}
            onInvited={(invitesPending) => showBatch((b) => ({ ...b, invitesPending }))}
            onUndo={askUndo}
          />
        ) : batch.status === 'undone' ? (
          <>
            <div className="flex items-center gap-2.5">
              <ArrowUturnLeftIcon className="h-6 w-6 shrink-0 text-slate-500" aria-hidden="true" />
              <StepTitle take={moved}>This import was undone</StepTitle>
            </div>
            <div className="mt-2">
              <UndoneNote undone={batch.undone ?? null} />
            </div>
            <div className="mt-6">{again}</div>
          </>
        ) : check ? (
          <CheckStep
            sheets={batch.sheets}
            check={check}
            changes={changes}
            outdated={outdated}
            busy={busy}
            error={error}
            onBack={backToFound}
            onCheck={() => void runCheck()}
            onApply={() => void apply()}
          />
        ) : (
          <FoundStep sheets={batch.sheets} headingsFoundIn={headingsFoundIn} unread={unread} edits={edits} movedHere={moved} checking={busy === 'check'} error={error} onCheck={() => void runCheck()} />
        )}
      </div>
      <ConfirmActionModal request={asking} onClose={() => setAsking(null)} />
    </>
  )
}

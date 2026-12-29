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
import { IMPORT_PATH, failureText, filledLine, leftOutCount, rowCounts, splitProblems, summaryLine } from '@/lib/listImport'
import { checkSaved, isGone, setupOf } from '@/lib/listImportSaves'
import { applyBatch, checkBatch, getBatch } from '@/services/listImportService'
import type { ImportBatch, ImportCheck, ImportSummary, ImportUndone } from '@/services/types/listImport'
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
  const showBatch = useCallback((next: (batch: ImportBatch) => ImportBatch) => {
    if (!latest.current) return
    latest.current = next(latest.current)
    setBatch(latest.current)
  }, [])
  const openBatch = useCallback((found: ImportBatch) => {
    latest.current = found
    setBatch(found)
  }, [])
  return { batch, latest, showBatch, openBatch }
}

export default function ImportFlow({ batchId }: { batchId: string }) {
  const router = useRouter()
  const { batch, latest, showBatch, openBatch } = useBatch()
  // 'removed': it was here, and someone threw it away meanwhile.
  const [missing, setMissing] = useState<'gone' | 'failed' | 'removed' | null>(null)
  // The answer, and what it is about (setupOf): it stands only while the sheets are still that.
  const [checked, setChecked] = useState<{ check: ImportCheck; of: string } | null>(null)
  const [busy, setBusy] = useState<'check' | 'apply' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Something was changed on this visit, so the title row says whether it is saved.
  const [touched, setTouched] = useState(false)
  // Moved between steps on this visit, so the new step's heading takes the keyboard.
  const [moved, setMoved] = useState(false)
  const [filled, setFilled] = useState<string | null>(null)
  const [undone, setUndone] = useState<ImportUndone | null>(null)
  const [asking, setAsking] = useState<ConfirmRequest | null>(null)

  const load = useCallback(() => getBatch(batchId).then(
    (found) => { openBatch(found); setMissing(null) },
    (err) => setMissing(isGone(err) ? 'gone' : 'failed'),
  ), [batchId, openBatch])
  useEffect(() => { void load() }, [load])

  const saved = useSheetEdits({ batchId, showBatch, onGone: () => removed() })
  const removed = () => {
    saved.cancel()
    setMissing('removed')
  }
  const edits: typeof saved = {
    ...saved,
    change: (sheetId, patch) => {
      setTouched(true)
      setError(null)
      saved.change(sheetId, patch)
    },
  }

  /** Where the import stands on the server; null when it can't be reached. A removed one ends the page. */
  const lookAgain = async (): Promise<ImportBatch | 'removed' | null> => {
    try {
      return await getBatch(batchId)
    } catch (err) {
      if (!isGone(err)) return null
      removed()
      return 'removed'
    }
  }

  const runCheck = async () => {
    setBusy('check')
    setError(null)
    try {
      const result = await checkSaved({
        flush: () => edits.flush(),
        hasFailures: edits.hasFailures,
        refusals: edits.refusals,
        sheets: () => latest.current?.sheets ?? [],
        check: () => checkBatch(batchId),
      })
      if (result.outcome === 'checked') {
        setChecked(result)
        setMoved(true)
      } else if (result.outcome === 'unsaved') setError('Your last change didn’t save. Press Retry at the top, then check again.')
      else if (result.outcome === 'refused') setError('Your last change couldn’t be made, so we put it back. Look it over, then check again.')
      else setError('Something changed while we were checking. Check again.')
    } catch (err) {
      const now = await lookAgain()
      if (now === 'removed') return
      if (now && now.status !== 'draft') openBatch(now)
      else setError(failureText(err, 'The lists couldn’t be checked. Try again in a minute.'))
    } finally {
      setBusy(null)
    }
  }

  const apply = async (fillBlanks: boolean) => {
    if (!checked) return
    const { check, of } = checked
    const leftOut: ImportSummary['leftOut'] = { count: leftOutCount(check), problems: splitProblems(check.problems).leftOut }
    /** It is in. The server's own list of what was left out is the better one. */
    const done = (now: ImportBatch) => {
      setMoved(true)
      openBatch({ ...now, summary: { ...now.summary, leftOut: now.summary?.leftOut ?? leftOut } })
    }
    setBusy('apply')
    setError(null)
    try {
      // Changed in another tab, or by someone else: that is not what was checked.
      const now = await lookAgain()
      if (now === 'removed') return
      if (!now) return setError('We couldn’t reach SchoolMule, so nothing was brought in. Check your connection and try again.')
      if (now.status !== 'draft' || setupOf(now.sheets) !== of) return openBatch(now)

      const { counts, invitesPending } = await applyBatch(batchId, { fillBlanks })
      setFilled(filledLine(counts))
      const created = { students: counts.students.created, staff: counts.staff.created, classes: counts.classes.created }
      done({ ...now, status: 'applied', appliedAt: new Date().toISOString(), summary: { ...now.summary, created }, invitesPending })
    } catch (err) {
      // It may have gone through though the answer never came: look before saying it failed.
      const now = await lookAgain()
      if (now === 'removed') return
      if (now && now.status !== 'draft') done(now)
      else setError(now ? failureText(err, 'Nothing was brought in. Try again in a minute.') : 'We lost the connection, so we can’t tell if your lists came in. Refresh this page to see.')
    } finally {
      setBusy(null)
    }
  }

  const backToFound = () => {
    setChecked(null)
    setError(null)
    setMoved(true)
  }

  if (!batch || missing === 'removed') {
    return (
      <>
        <PageHeader title="Bring in your lists" back={<Back />} />
        <div className={PAGE_BODY}>
          {missing === 'removed' ? (
            <EmptyState icon={DocumentMagnifyingGlassIcon} title="This import was removed" description="Someone threw its files away, so there is nothing left to bring in from it." action={again} />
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
  // The year it was dropped into, whatever the menu shows now.
  const year = batch.schoolYear ?? null
  const askDiscard = () => setAsking(discardRequest(batch, () => {
    edits.cancel()
    router.push(IMPORT_PATH)
  }))
  const askUndo = () => setAsking(undoRequest(batch, (result) => {
    setUndone(result)
    setMoved(true)
    showBatch((b) => ({ ...b, status: 'undone' }))
  }))

  return (
    <>
      <PageHeader
        title="Bring in your lists"
        meta={[draft && summaryLine(rowCounts(batch.sheets)), year && `${year.label} school year`].filter(Boolean).join(' · ')}
        back={<Back />}
        actions={draft && (
          <>
            {touched && !checked && <SaveStatusPill status={edits.status} onRetry={() => void edits.retry()} className="mr-1" />}
            <button type="button" disabled={busy !== null} onClick={askDiscard} className={headerButton}>Throw away</button>
          </>
        )}
      />
      <div className={`${PAGE_BODY} max-w-5xl`}>
        {(draft || batch.status === 'applied') && (
          <div className="mb-6 max-w-lg"><Stepper steps={STEPS} at={draft ? (checked ? 1 : 0) : 2} /></div>
        )}
        {draft && <YearWarning year={year} otherwise="If that isn’t what you want, throw these files away, choose the year at the top of the menu and drop them in again." />}
        {batch.status === 'applied' ? (
          <DoneStep
            batch={batch}
            filled={filled}
            justNow={moved}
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
              <UndoneNote undone={undone} />
            </div>
            <div className="mt-6">{again}</div>
          </>
        ) : batch.status === 'failed' ? (
          <EmptyState icon={ExclamationTriangleIcon} title="This import didn’t go through" description="Nothing from it was saved to your school. Drop the same files in to try again." action={again} />
        ) : checked ? (
          <CheckStep
            sheets={batch.sheets}
            check={checked.check}
            outdated={setupOf(batch.sheets) !== checked.of}
            busy={busy}
            error={error}
            onBack={backToFound}
            onCheck={() => void runCheck()}
            onApply={(fillBlanks) => void apply(fillBlanks)}
          />
        ) : (
          <FoundStep sheets={batch.sheets} edits={edits} movedHere={moved} checking={busy === 'check'} error={error} onCheck={() => void runCheck()} />
        )}
      </div>
      <ConfirmActionModal request={asking} onClose={() => setAsking(null)} />
    </>
  )
}

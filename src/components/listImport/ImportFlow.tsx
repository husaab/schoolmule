'use client'

// One import, from what was dropped to what came in: What we found, Check,
// Done, on one page. Where it is comes from the server's status, so a refresh
// or a link opens it at the right step; only the check itself is asked again.

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeftIcon, ArrowUturnLeftIcon, DocumentMagnifyingGlassIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import SaveStatusPill from '@/components/classroom/SaveStatusPill'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import Stepper from '@/components/shared/Stepper'
import PageHeader, { PAGE_BODY, headerBack, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { IMPORT_PATH, failureText, filledLine, rowCounts, summaryLine } from '@/lib/listImport'
import { isApiError } from '@/services/apiClient'
import { applyBatch, checkBatch, getBatch } from '@/services/listImportService'
import type { ImportBatch, ImportCheck, ImportUndone } from '@/services/types/listImport'
import CheckStep from './CheckStep'
import DoneStep from './DoneStep'
import FoundStep from './FoundStep'
import StepTitle from './StepTitle'
import UndoneNote from './UndoneNote'
import { discardRequest, undoRequest } from './requests'
import { useSheetEdits } from './useSheetEdits'

const STEPS = ['What we found', 'Check', 'Done']

const Back = () => (
  <Link href={IMPORT_PATH} className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> Your imports</Link>
)
const again = <Link href={IMPORT_PATH} className={headerPrimary}>Bring in your lists</Link>

export default function ImportFlow({ batchId }: { batchId: string }) {
  const router = useRouter()
  const [batch, setBatch] = useState<ImportBatch | null>(null)
  const [missing, setMissing] = useState<'gone' | 'failed' | null>(null)
  const [check, setCheck] = useState<ImportCheck | null>(null)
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
    (found) => { setBatch(found); setMissing(null) },
    (err) => setMissing(isApiError(err) && err.status === 404 ? 'gone' : 'failed'),
  ), [batchId])
  useEffect(() => { void load() }, [load])

  const saved = useSheetEdits(batchId, setBatch)
  const edits: typeof saved = {
    ...saved,
    change: (sheetId, patch) => {
      setTouched(true)
      setError(null)
      saved.change(sheetId, patch)
    },
  }

  /** It may have gone through though the answer never came, or been finished in another tab: look before saying it failed. */
  const failedAt = async (err: unknown, fallback: string, cantTell = fallback) => {
    const now = await getBatch(batchId).catch(() => null)
    if (now && now.status !== 'draft') {
      setMoved(true)
      setBatch(now)
    } else {
      setError(now ? failureText(err, fallback) : cantTell)
    }
  }

  const runCheck = async () => {
    setBusy('check')
    setError(null)
    try {
      await edits.flush()
      if (edits.hasFailures()) setError('Your last change didn’t save. Press Retry at the top, then check again.')
      else {
        setCheck(await checkBatch(batchId))
        setMoved(true)
      }
    } catch (err) {
      await failedAt(err, 'The lists couldn’t be checked. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  const apply = async (fillBlanks: boolean) => {
    setBusy('apply')
    setError(null)
    try {
      const { counts, invitesPending } = await applyBatch(batchId, { fillBlanks })
      setFilled(filledLine(counts))
      setMoved(true)
      const created = { students: counts.students.created, staff: counts.staff.created, classes: counts.classes.created }
      setBatch((b) => b && { ...b, status: 'applied', appliedAt: new Date().toISOString(), summary: { ...b.summary, created }, invitesPending })
    } catch (err) {
      await failedAt(err, 'Nothing was brought in. Try again in a minute.', 'We lost the connection, so we can’t tell if your lists came in. Refresh this page to see.')
    } finally {
      setBusy(null)
    }
  }

  const backToFound = () => {
    setCheck(null)
    setError(null)
    setMoved(true)
  }

  if (!batch) {
    return (
      <>
        <PageHeader title="Bring in your lists" back={<Back />} />
        <div className={PAGE_BODY}>
          {missing === 'gone' ? (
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
  const askDiscard = () => setAsking(discardRequest(batch, () => {
    edits.cancel()
    router.push(IMPORT_PATH)
  }))
  const askUndo = () => setAsking(undoRequest(batch, (result) => {
    setUndone(result)
    setMoved(true)
    setBatch((b) => b && { ...b, status: 'undone' })
  }))

  return (
    <>
      <PageHeader
        title="Bring in your lists"
        meta={draft ? summaryLine(rowCounts(batch.sheets)) : undefined}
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
        {batch.status === 'applied' ? (
          <DoneStep
            batch={batch}
            filled={filled}
            justNow={moved}
            onInvited={(invitesPending) => setBatch((b) => b && { ...b, invitesPending })}
            onUndo={askUndo}
          />
        ) : batch.status === 'undone' ? (
          <>
            <div className="flex items-center gap-2.5">
              <ArrowUturnLeftIcon className="h-6 w-6 shrink-0 text-slate-500" aria-hidden="true" />
              <StepTitle take={moved}>This import was undone</StepTitle>
            </div>
            <div className="mt-2">
              {undone ? <UndoneNote undone={undone} /> : <p className="text-sm text-slate-600">What it added was taken out, except anything that had been changed since.</p>}
            </div>
            <div className="mt-6">{again}</div>
          </>
        ) : batch.status === 'failed' ? (
          <EmptyState icon={ExclamationTriangleIcon} title="This import didn’t go through" description="Nothing from it was saved to your school. Drop the same files in to try again." action={again} />
        ) : check ? (
          <CheckStep sheets={batch.sheets} check={check} applying={busy === 'apply'} error={error} onBack={backToFound} onApply={(fillBlanks) => void apply(fillBlanks)} />
        ) : (
          <FoundStep sheets={batch.sheets} edits={edits} movedHere={moved} checking={busy === 'check'} error={error} onCheck={() => void runCheck()} />
        )}
      </div>
      <ConfirmActionModal request={asking} onClose={() => setAsking(null)} />
    </>
  )
}

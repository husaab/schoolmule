'use client'

// One import, from what was dropped to what came in: What we found, Check,
// Done, on one page. Where it is comes from the server's status, so a refresh
// or a link opens it at the right step (useImport).

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUturnLeftIcon, DocumentMagnifyingGlassIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import SaveStatusPill from '@/components/classroom/SaveStatusPill'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import Stepper from '@/components/shared/Stepper'
import HeaderBack from '@/components/shell/HeaderBack'
import PageHeader, { PAGE_BODY, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { IMPORT_PATH, rowCounts, summaryLine } from '@/lib/listImport'
import CheckStep from './CheckStep'
import DoneStep from './DoneStep'
import FoundStep from './FoundStep'
import StepTitle from './StepTitle'
import UndoneNote from './UndoneNote'
import YearWarning from './YearWarning'
import { discardRequest, undoRequest } from './requests'
import { useImport } from './useImport'

const STEPS = ['What we found', 'Check', 'Done']

const back = <HeaderBack href={IMPORT_PATH}>Your imports</HeaderBack>
const again = <Link href={IMPORT_PATH} className={headerPrimary}>Bring in your lists</Link>

export default function ImportFlow({ batchId }: { batchId: string }) {
  const router = useRouter()
  const { batch, headingsFoundIn, missing, retryLoad, check, changes, outdated, unread, busy, error, touched, moved, nothingUndone, edits, runCheck, apply, backToFound, afterUndo, invited } = useImport(batchId)
  const [asking, setAsking] = useState<ConfirmRequest | null>(null)

  if (!batch || missing) {
    return (
      <>
        <PageHeader title="Bring in your lists" back={back} />
        <div className={PAGE_BODY}>
          {missing === 'removed' || missing === 'expired' ? (
            <EmptyState icon={DocumentMagnifyingGlassIcon} title="This import is no longer here" description="Unfinished lists are kept for 30 days." action={again} />
          ) : missing === 'gone' ? (
            <EmptyState icon={DocumentMagnifyingGlassIcon} title="This import isn’t available" description="It may have been thrown away, or bringing in lists may be switched off for your school." action={again} />
          ) : missing === 'failed' ? (
            <EmptyState
              icon={ExclamationTriangleIcon}
              title="This import didn’t load"
              action={<button type="button" onClick={retryLoad} className={headerButton}>Try again</button>}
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

  return (
    <>
      <PageHeader
        title="Bring in your lists"
        meta={[draft && summaryLine(rowCounts(batch.sheets)), year && `${year.label} school year`].filter(Boolean).join(' · ')}
        back={back}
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
            onInvited={invited}
            onUndo={() => setAsking(undoRequest(batch, afterUndo))}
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

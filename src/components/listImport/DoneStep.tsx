'use client'

// Step 3, Done: what came in, inviting the staff and the parents it made, and undoing it.

import { useMemo } from 'react'
import Link from 'next/link'
import { CheckCircleIcon } from '@heroicons/react/24/outline'
import { headerButton } from '@/components/shell/PageHeader'
import { canUndo, doneProblems, importTime, linkedLine, listCounts, summaryLine } from '@/lib/listImport'
import type { ImportBatch, UndoneResult } from '@/services/types/listImport'
import DoneProblems from './DoneProblems'
import InvitePeople from './InvitePeople'
import SheetNotes from './SheetNotes'
import StepTitle from './StepTitle'
import UndoneNote from './UndoneNote'

export const SEE_THEM = [
  { href: '/students', label: 'Students' },
  { href: '/admin-panel/users', label: 'Users' },
  { href: '/classes', label: 'Classes' },
]

interface Props {
  batch: ImportBatch
  justNow: boolean
  /** An undo was tried, and nothing could be taken back: what was kept and why. */
  nothingUndone: UndoneResult | null
  onInvited: (stillPending: number) => void
  onUndo: () => void
}

export default function DoneStep({ batch, justNow, nothingUndone, onInvited, onUndo }: Props) {
  const now = useMemo(() => new Date(), [])
  const created = listCounts(batch)
  const made = summaryLine(created)
  const linked = batch.summary?.linkedParents ?? 0
  const { lists, totals } = useMemo(() => doneProblems(batch.summary), [batch.summary])
  const { notes } = lists
  const nothingSaid = !totals.leftOut && !totals.unsure && !notes.length

  return (
    <>
      <div className="flex items-center gap-2.5">
        <CheckCircleIcon className="h-7 w-7 shrink-0 text-emerald-700" aria-hidden="true" />
        <StepTitle take={justNow}>{made || linked || !created ? 'Your lists are in' : 'Nothing new came in'}</StepTitle>
      </div>
      <p className="mt-2 text-[15px] text-slate-700">
        {made ? `We added ${made}.` : created && !linked && nothingSaid && 'Everyone in your lists was already here.'}
        {linked > 0 && ` ${linkedLine(linked)}`}
        {totals.leftOut > 0 && ` ${totals.leftOut.toLocaleString('en-CA')} ${totals.leftOut === 1 ? 'row was' : 'rows were'} left out.`}
      </p>
      {notes.length > 0 && <div className="mt-2 max-w-[68ch] space-y-1 text-sm text-slate-600"><SheetNotes notes={notes} sheets={batch.sheets} isIn /></div>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-600">See them in</span>
        {SEE_THEM.map(({ href, label }) => <Link key={href} href={href} className={headerButton}>{label}</Link>)}
      </div>

      <InvitePeople batchId={batch.batchId} pending={batch.invitesPending ?? 0} onInvited={onInvited} className="mt-10 max-w-3xl border-t border-line pt-5" />

      <DoneProblems batch={batch} />

      <section aria-labelledby="undo-import" className="mt-10 max-w-3xl border-t border-line pt-5">
        <h3 id="undo-import" className="font-display text-lg font-semibold text-slate-900">Not what you wanted?</h3>
        {canUndo(batch, now) ? (
          <>
            <p className="mt-1 text-sm text-slate-600">
              This came in{batch.appliedAt && ` ${importTime(batch.appliedAt)}`} and can be undone for 30 days. Anything changed since is kept.
            </p>
            {nothingUndone && <div className="mt-3"><UndoneNote undone={nothingUndone} nothing /></div>}
            <button type="button" onClick={onUndo} className={`${headerButton} mt-3`}>Undo this import</button>
          </>
        ) : (
          <p className="mt-1 text-sm text-slate-600">An import can be undone for 30 days, and this one is older. You can still change or remove anything it added.</p>
        )}
      </section>
    </>
  )
}

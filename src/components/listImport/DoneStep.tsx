'use client'

// Step 3, Done: what came in, inviting the staff it made, and undoing it.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircleIcon } from '@heroicons/react/24/outline'
import { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import { canUndo, failureText, importTime, invitesLine, listCounts, splitProblems, summaryLine, unlistedRows } from '@/lib/listImport'
import { sendBatchInvites } from '@/services/listImportService'
import type { ImportBatch } from '@/services/types/listImport'
import ProblemList from './ProblemList'
import StepTitle from './StepTitle'

export const SEE_THEM = [
  { href: '/students', label: 'Students' },
  { href: '/admin-panel/users', label: 'Users' },
  { href: '/classes', label: 'Classes' },
]

interface Props {
  batch: ImportBatch
  /** "Filled in blanks on 2 students…", right after it came in. */
  filled: string | null
  justNow: boolean
  onInvited: (stillPending: number) => void
  onUndo: () => void
}

export default function DoneStep({ batch, filled, justNow, onInvited, onUndo }: Props) {
  const [sending, setSending] = useState(false)
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null)
  const now = useMemo(() => new Date(), [])
  const created = listCounts(batch)
  const made = summaryLine(created)
  // Without a count from the server, the staff it made are the ones who may need one.
  const { invitesPending } = batch
  const toInvite = invitesPending ?? created?.staff ?? 0
  const { leftOut } = batch.summary ?? {}
  const leftOutRows = splitProblems(leftOut?.problems ?? []).leftOut

  const invite = async () => {
    setSending(true)
    setSaid(null)
    try {
      const result = await sendBatchInvites(batch.batchId)
      setSaid({ text: invitesLine(result), bad: result.refused > 0 })
      onInvited(result.refused)
    } catch (err) {
      setSaid({ text: failureText(err, "The invitations didn't go out. Try again in a minute."), bad: true })
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <div className="flex items-center gap-2.5">
        <CheckCircleIcon className="h-7 w-7 shrink-0 text-emerald-700" aria-hidden="true" />
        <StepTitle take={justNow}>{made || !created ? 'Your lists are in' : 'Nothing new came in'}</StepTitle>
      </div>
      <p className="mt-2 text-[15px] text-slate-700">
        {made ? `We added ${made}.` : created && 'Everyone in your lists was already here.'}
        {filled && ` ${filled}`}
        {Boolean(leftOut?.count) && ` ${leftOut?.count.toLocaleString('en-CA')} ${leftOut?.count === 1 ? 'row was' : 'rows were'} left out.`}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-600">See them in</span>
        {SEE_THEM.map(({ href, label }) => <Link key={href} href={href} className={headerButton}>{label}</Link>)}
      </div>

      {(toInvite > 0 || said) && (
        <section aria-labelledby="invite-staff" className="mt-10 max-w-3xl border-t border-line pt-5">
          <h3 id="invite-staff" className="font-display text-lg font-semibold text-slate-900">Invite your staff</h3>
          {toInvite > 0 && (
            <p className="mt-1 text-sm text-slate-600">
              {invitesPending === undefined
                ? 'The staff you brought in can’t sign in until they have an invitation. Each gets an email to set a password.'
                : `${invitesPending} ${invitesPending === 1 ? 'person has' : 'people have'} no invitation yet, so they can’t sign in. Each gets an email to set a password.`}
            </p>
          )}
          {said && <p role={said.bad ? 'alert' : 'status'} className={`mt-2 text-sm font-medium ${said.bad ? 'text-amber-800' : 'text-emerald-700'}`}>{said.text}</p>}
          {toInvite > 0 && (
            <button type="button" disabled={sending} onClick={() => void invite()} className={`${headerPrimary} mt-3`}>
              {sending ? 'Sending…' : said ? 'Try again' : 'Invite your staff now'}
            </button>
          )}
        </section>
      )}

      {leftOut && leftOut.count > 0 && (
        <ProblemList title="Left out" problems={leftOutRows} unlisted={unlistedRows(leftOut.count, leftOutRows)} sheets={batch.sheets}>
          <p>To add these, bring the file in again and put right what is listed here, or add them by hand. Whoever is already here isn’t added twice.</p>
        </ProblemList>
      )}

      <section aria-labelledby="undo-import" className="mt-10 max-w-3xl border-t border-line pt-5">
        <h3 id="undo-import" className="font-display text-lg font-semibold text-slate-900">Not what you wanted?</h3>
        {canUndo(batch, now) ? (
          <>
            <p className="mt-1 text-sm text-slate-600">
              This came in{batch.appliedAt && ` ${importTime(batch.appliedAt)}`} and can be undone for 30 days. Anything changed since is kept.
            </p>
            <button type="button" onClick={onUndo} className={`${headerButton} mt-3`}>Undo this import</button>
          </>
        ) : (
          <p className="mt-1 text-sm text-slate-600">An import can be undone for 30 days, and this one is older. You can still change or remove anything it added.</p>
        )}
      </section>
    </>
  )
}

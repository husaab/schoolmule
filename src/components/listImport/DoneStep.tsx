'use client'

// Step 3, Done: what came in, inviting the staff it made, and undoing it.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircleIcon } from '@heroicons/react/24/outline'
import { headerButton, headerPrimary } from '@/components/shell/PageHeader'
import { PROBLEMS_LISTED, canUndo, failureText, importTime, invitesLine, invitingLine, listCounts, rowsIn, splitProblems, summaryLine, unlistedRows } from '@/lib/listImport'
import { getBatch, sendBatchInvites } from '@/services/listImportService'
import type { ImportBatch, UndoneResult } from '@/services/types/listImport'
import ProblemList from './ProblemList'
import StepTitle from './StepTitle'
import UndoneNote from './UndoneNote'
import UnreadRows from './UnreadRows'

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
  const [sending, setSending] = useState(false)
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null)
  const now = useMemo(() => new Date(), [])
  const created = listCounts(batch)
  const made = summaryLine(created)
  const toInvite = batch.invitesPending ?? 0
  const { leftOut } = batch.summary ?? {}
  // The check's problems, as the server keeps them: the first 200, for 30 days.
  const problems = leftOut?.problems ?? []
  const { leftOut: leftOutRows, unsure, unread, whoIsWho, people, withoutValue } = splitProblems(problems)

  const invite = async () => {
    setSending(true)
    setSaid(null)
    try {
      const result = await sendBatchInvites(batch.batchId)
      setSaid({ text: invitesLine(result), bad: result.refused > 0 })
      onInvited(result.refused)
    } catch (err) {
      // Some may be on their way though the answer never came: say how many are left, not that none went.
      const now = await getBatch(batch.batchId).catch(() => null)
      if (now?.invitesPending !== undefined) onInvited(now.invitesPending)
      setSaid({ text: failureText(err, "The invitations stopped. Try again in a minute: nobody gets two."), bad: true })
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
        {made ? `We added ${made}.` : created && !leftOut?.rows && !unsure.length && !unread.length && 'Everyone in your lists was already here.'}
        {Boolean(leftOut?.rows) && ` ${leftOut?.rows.toLocaleString('en-CA')} ${leftOut?.rows === 1 ? 'row was' : 'rows were'} left out.`}
      </p>
      {unread.length > 0 && <div className="mt-2 text-sm text-slate-600"><UnreadRows notes={unread} sheets={batch.sheets} /></div>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-600">See them in</span>
        {SEE_THEM.map(({ href, label }) => <Link key={href} href={href} className={headerButton}>{label}</Link>)}
      </div>

      {(toInvite > 0 || said) && (
        <section aria-labelledby="invite-staff" className="mt-10 max-w-3xl border-t border-line pt-5">
          <h3 id="invite-staff" className="font-display text-lg font-semibold text-slate-900">Invite your staff</h3>
          {toInvite > 0 && (
            <p className="mt-1 text-sm text-slate-600">
              {`${toInvite} ${toInvite === 1 ? 'person has' : 'people have'} no invitation yet, so they don’t know about their account. Each gets an email to set a password.`}
            </p>
          )}
          {sending && <p role="status" className="mt-2 text-sm font-medium text-slate-900">{invitingLine(toInvite)} You can go on working meanwhile.</p>}
          {said && <p role={said.bad ? 'alert' : 'status'} className={`mt-2 text-sm font-medium ${said.bad ? 'text-amber-800' : 'text-emerald-700'}`}>{said.text}</p>}
          {toInvite > 0 && (
            <button type="button" disabled={sending} onClick={() => void invite()} className={`${headerPrimary} mt-3`}>
              {sending ? 'Sending…' : said ? 'Try again' : 'Invite your staff now'}
            </button>
          )}
        </section>
      )}

      {/* What was wrong with them is kept for 30 days; how many there were, for good. */}
      {leftOut && leftOutRows.length > 0 && (
        <ProblemList title="Left out" count={leftOut.rows} problems={leftOutRows} sheets={batch.sheets}>
          <p>Put right what is listed here and bring the file in again. Whoever is already here isn’t added twice. You can also add them by hand.</p>
          {unlistedRows(leftOut.rows, leftOutRows) > 0 && <p>Showing the first {leftOutRows.length}.</p>}
        </ProblemList>
      )}

      {unsure.length > 0 && (
        <ProblemList title="Already here, but we weren’t sure" count={unsure.length} problems={unsure} sheets={batch.sheets}>
          <p>These rows didn’t come in. If one of them is a different child, add them by hand in Students.</p>
        </ProblemList>
      )}

      {whoIsWho.length > 0 && (
        <ProblemList title="Make sure of these students" count={rowsIn(whoIsWho)} problems={whoIsWho} sheets={batch.sheets}>
          <p>Each line says what was done. If something isn’t right, correct it in Students.</p>
        </ProblemList>
      )}
      {people.length > 0 && (
        <ProblemList title="Make sure of these people" count={people.length} problems={people} sheets={batch.sheets}>
          <p>Each of them came in with a new account. If someone has two now, archive one of them in Users.</p>
        </ProblemList>
      )}
      {withoutValue.length > 0 && (
        <ProblemList title="Came in without this value" count={withoutValue.length} problems={withoutValue} sheets={batch.sheets}>
          <p>These rows came in. Only what is listed here was left blank, and you can add it by hand.</p>
        </ProblemList>
      )}
      {problems.length >= PROBLEMS_LISTED && <p className="mt-4 text-sm text-slate-600">We keep the first {PROBLEMS_LISTED} lines like these, so there may be more.</p>}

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

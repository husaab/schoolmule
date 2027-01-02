'use client'

// Inviting the staff and the parents an import made, for the page (DoneStep)
// and the dialog (ImportDialog). They go out a few at a time, so that a long
// list isn't one long call; whoever is left can be invited from here later.

import { useId, useState } from 'react'
import { Button } from '@/components/shared/modalKit'
import { failureText, inviteAll, invitesLine, invitingLine } from '@/lib/listImport'
import { getBatch, sendBatchInvites } from '@/services/listImportService'

interface Props {
  batchId: string
  /** Who has no invitation yet. */
  pending: number
  onInvited: (stillPending: number) => void
  className?: string
}

export default function InvitePeople({ batchId, pending, onInvited, className = '' }: Props) {
  const id = useId()
  const [going, setGoing] = useState<{ sent: number; of: number } | null>(null)
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null)
  if (!pending && !said) return null

  const invite = async () => {
    setGoing({ sent: 0, of: pending })
    setSaid(null)
    try {
      const so = await inviteAll((most) => sendBatchInvites(batchId, most), ({ sent, pending: left }) => {
        setGoing({ sent, of: pending })
        onInvited(left)
      })
      setSaid({ text: invitesLine(so), bad: so.pending > 0 })
    } catch (err) {
      // Some may be on their way though the answer never came: say how many are left, not that none went.
      const now = await getBatch(batchId).catch(() => null)
      if (now?.invitesPending !== undefined) onInvited(now.invitesPending)
      setSaid({ text: failureText(err, "We can't tell if they have all gone out. Try again in a few minutes: nobody gets two."), bad: true })
    } finally {
      setGoing(null)
    }
  }

  return (
    <section aria-labelledby={id} className={className}>
      <h3 id={id} className="font-display text-lg font-semibold text-slate-900">Invite them</h3>
      {pending > 0 && !going && (
        <p className="mt-1 text-sm text-slate-600">
          {`${pending.toLocaleString('en-CA')} ${pending === 1 ? 'person has' : 'people have'} no invitation yet, so they don’t know about their account. Each gets an email to set a password.`}
        </p>
      )}
      {going && (
        <p role="status" className="mt-1 text-sm font-medium text-slate-900">
          {going.sent ? `${going.sent.toLocaleString('en-CA')} of ${going.of.toLocaleString('en-CA')} sent.` : invitingLine(going.of)} Keep this tab open until they have all gone out.
        </p>
      )}
      {said && <p role={said.bad ? 'alert' : 'status'} className={`mt-2 text-sm font-medium ${said.bad ? 'text-amber-800' : 'text-emerald-700'}`}>{said.text}</p>}
      {pending > 0 && (
        <Button type="button" loading={going !== null} onClick={() => void invite()} className="mt-3">
          {going ? 'Sending…' : said ? 'Try again' : pending === 1 ? 'Send the invite' : `Send ${pending.toLocaleString('en-CA')} invites`}
        </Button>
      )}
    </section>
  )
}

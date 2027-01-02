'use client'

// Inviting the parents whose emails are on the students' files already, all at
// once. Everyone is ticked; the school looks over the list and presses once.

import { useMemo, useState } from 'react'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { ON_FILE_AT_ONCE, blockedText, onFileDone } from '@/lib/addPeople'
import { failureText } from '@/lib/listImport'
import { chunk, gradeLabel } from '@/lib/studentAccounts'
import { inviteParentsOnFile } from '@/services/adminUserService'
import type { ParentInviteStatus, ParentOnFile, ParentsOnFile as OnFile } from '@/services/types/adminUser'

const childrenLine = ({ children }: ParentOnFile) => children.map((c) => `${c.name} (${gradeLabel(c.grade)})`).join(', ')
const number = (n: number) => n.toLocaleString('en-CA')

interface Props {
  onFile: OnFile
  onBack: () => void
  /** Some were invited: read the files again. -> once that is done */
  onInvited: () => Promise<void>
  /** Nothing may close the dialog meanwhile. */
  onBusy: (busy: boolean) => void
  onClose: () => void
}

export default function ParentsOnFile({ onFile: { parents, studentsWithoutEmail, invitesLeft }, onBack, onInvited, onBusy, onClose }: Props) {
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set())
  const [going, setGoing] = useState<{ done: number; of: number } | null>(null)
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null)
  const ready = useMemo(() => parents.filter((p) => !p.blocked), [parents])
  const blocked = useMemo(() => parents.filter((p) => p.blocked), [parents])
  const ticked = ready.filter((p) => !leftOut.has(p.email))
  const emails = ticked.filter((p) => !p.hasAccount).length
  const overToday = invitesLeft !== null && emails > invitesLeft

  const toggle = (email: string) => setLeftOut((prev) => {
    const next = new Set(prev)
    if (!next.delete(email)) next.add(email)
    return next
  })

  const send = async () => {
    const all = ticked.map((p) => p.email)
    const results: { status: ParentInviteStatus }[] = []
    setSaid(null)
    setGoing({ done: 0, of: all.length })
    onBusy(true)
    let why = ''
    try {
      for (const some of chunk(all, ON_FILE_AT_ONCE)) {
        results.push(...(await inviteParentsOnFile(some)).data.results)
        setGoing({ done: results.length, of: all.length })
        if (results.some((r) => r.status === 'full')) break
      }
    } catch (err) {
      why = failureText(err, 'Something went wrong on our side.')
    }
    const { text, bad } = onFileDone(results, all.length - results.length)
    setSaid({ text: why ? `${why} ${text}` : text, bad: bad || why !== '' })
    await onInvited()
    setGoing(null)
    onBusy(false)
  }

  return (
    <>
      <ModalHeader title="Invite parents" subtitle="From your student files. Each gets an email to set a password, and sees only their own children." />
      <ModalBody>
        {said && <p role={said.bad ? 'alert' : 'status'} className={`rounded-lg px-4 py-2.5 text-sm font-medium ${said.bad ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>{said.text}</p>}
        {ready.length > 0 ? (
          <>
            {overToday && <p className="text-sm text-slate-600">Your school can send {number(invitesLeft)} more {invitesLeft === 1 ? 'invite' : 'invites'} today. The others can go out tomorrow, from here.</p>}
            <div className="rounded-2xl border border-line">
              <label className="flex cursor-pointer items-center gap-3 border-b border-line px-4 py-2.5 text-sm font-medium text-slate-900">
                <input
                  type="checkbox"
                  checked={ticked.length === ready.length}
                  disabled={going !== null}
                  ref={(box) => { if (box) box.indeterminate = ticked.length > 0 && ticked.length < ready.length }}
                  onChange={(e) => setLeftOut(e.target.checked ? new Set() : new Set(ready.map((p) => p.email)))}
                  className="h-4 w-4 cursor-pointer accent-cyan-600"
                />
                Everyone ({number(ready.length)})
              </label>
              <ul className="divide-y divide-line">
                {ready.map((p) => (
                  <li key={p.email}>
                    <label className="flex cursor-pointer items-start gap-3 px-4 py-2.5 text-sm hover:bg-slate-50">
                      <input type="checkbox" checked={!leftOut.has(p.email)} disabled={going !== null} onChange={() => toggle(p.email)} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-cyan-600" />
                      <span className="min-w-0 flex-1 break-words text-slate-600">
                        <bdi className="font-medium text-slate-900">{p.name}</bdi> · {childrenLine(p)}
                        <span className="block text-slate-500">{p.email}{p.hasAccount && ' · Has an account, so they only get linked'}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : !said && <p className="text-sm text-slate-600">Every parent with an email on your student files is on SchoolMule already.</p>}

        {blocked.length > 0 && (
          <section aria-labelledby="on-file-blocked">
            <h3 id="on-file-blocked" className="text-sm font-semibold text-slate-900">Can’t be invited yet ({number(blocked.length)})</h3>
            <ul className="mt-1 divide-y divide-line border-y border-line text-sm">
              {blocked.map((p) => (
                <li key={p.email} className="break-words py-2.5">
                  <bdi className="font-medium text-slate-900">{p.name}</bdi> <span className="text-slate-600">{p.email} · {childrenLine(p)}</span>
                  {p.blocked && <span className="block text-amber-800">{blockedText(p.blocked)}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {studentsWithoutEmail > 0 && (
          <p className="text-sm text-slate-600">
            {number(studentsWithoutEmail)} {studentsWithoutEmail === 1 ? 'student has' : 'students have'} no parent email on file. Add it on the student’s page, or add the parent here yourself.
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        {going && <p role="status" className="mr-auto text-sm text-slate-600">{number(going.done)} of {number(going.of)} done. Keep this open.</p>}
        <Button type="button" variant="secondary" disabled={going !== null} onClick={onBack}>Back</Button>
        {ready.length > 0
          ? <Button type="button" loading={going !== null} disabled={!ticked.length} onClick={() => void send()}>{going ? 'Sending…' : `Invite ${number(ticked.length)} ${ticked.length === 1 ? 'parent' : 'parents'}`}</Button>
          : <Button type="button" onClick={onClose}>Done</Button>}
      </ModalFooter>
    </>
  )
}

'use client'

// Accepting children from a form, on one response or many: what would happen
// to each, the few things to choose, then what was done. The server works the
// plan out again when it saves, so only the choices travel (lib/acceptForm).

import { useCallback, useEffect, useRef, useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader, selectClass } from '@/components/shared/modalKit'
import { acceptBlocker, acceptDone, acceptLabel, choiceOf, choicesFor, classesLine, invitable, newRows, readChoice } from '@/lib/acceptForm'
import { blockedText, ON_FILE_AT_ONCE, onFileDone } from '@/lib/addPeople'
import { failureText } from '@/lib/listImport'
import { chunk, gradeLabel } from '@/lib/studentAccounts'
import { inviteParentsOnFile } from '@/services/adminUserService'
import { acceptResponses, previewAccept } from '@/services/registrationImportService'
import type { ParentInviteStatus } from '@/services/types/adminUser'
import type { AcceptDecision, AcceptDone, AcceptInvite, AcceptOptions, AcceptPreview, AcceptRow } from '@/services/types/registrationAccept'

interface Props {
  formId: string
  /** Who to accept; null while the dialog is closed. */
  submissionIds: string[] | null
  /** Goes up when the import setup was changed, so the plan is worked out again. */
  setupVersion: number
  onClose: () => void
  /** Something was accepted: the list behind is old. */
  onAccepted: () => void
  onSetUp: () => void
}

export default function AcceptDialog({ submissionIds, onClose, ...rest }: Props) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal isOpen={submissionIds !== null} onClose={() => { if (!busy) onClose() }} size="2xl" ariaLabel="Accept">
      {submissionIds && <Accept key={submissionIds.join()} submissionIds={submissionIds} onClose={onClose} onBusy={setBusy} {...rest} />}
    </Modal>
  )
}

function Accept({ formId, submissionIds, setupVersion, onClose, onAccepted, onSetUp, onBusy }: Omit<Props, 'submissionIds'> & { submissionIds: string[]; onBusy: (busy: boolean) => void }) {
  const [plan, setPlan] = useState<AcceptPreview | null>(null)
  const [options, setOptions] = useState<AcceptOptions | null>(null)
  const [yearId, setYearId] = useState<string | undefined>()
  const [decisions, setDecisions] = useState<Record<string, AcceptDecision>>({})
  const [matches, setMatches] = useState<Record<string, string>>({})
  const [reading, setReading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<AcceptDone | null>(null)
  const asked = useRef(0)
  const invites = useInvites(onBusy)

  const read = useCallback(async () => {
    const turn = ++asked.current
    setReading(true)
    setProblem(null)
    try {
      const { data } = await previewAccept(formId, { submissionIds, schoolYearId: yearId, decisions, matches })
      if (turn !== asked.current) return
      setPlan(data)
      setOptions((o) => o ?? data.options)
    } catch (err) {
      if (turn === asked.current) setProblem(failureText(err, 'This couldn’t be worked out. Please try again.'))
    } finally {
      if (turn === asked.current) setReading(false)
    }
  }, [formId, submissionIds, yearId, decisions, matches])
  useEffect(() => { void read() }, [read, setupVersion])

  const choose = (row: AcceptRow, choice: string) => {
    const { decision, studentId } = readChoice(choice)
    setDecisions((d) => ({ ...d, [row.submissionId]: decision }))
    setMatches((m) => {
      const next = { ...m }
      if (studentId) next[row.submissionId] = studentId
      else delete next[row.submissionId]
      return next
    })
  }

  const save = async () => {
    if (!plan || !options) return
    setSaving(true)
    onBusy(true)
    setProblem(null)
    try {
      const { data } = await acceptResponses(formId, { submissionIds, schoolYearId: plan.schoolYearId, decisions, matches, options: { ...options, invite: options.invite && plan.canInvite } })
      setDone(data)
      onAccepted()
      onBusy(false)
      const people = invitable(data.invite)
      if (options.invite && plan.canInvite && people.length > 0) void invites.send(people)
    } catch (err) {
      onBusy(false)
      setProblem(failureText(err, 'This couldn’t be saved, and nobody was accepted. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  if (done) return <AcceptedStep done={done} invite={Boolean(options?.invite && plan?.canInvite)} invites={invites} onClose={onClose} />

  const year = plan?.years.find((y) => y.schoolYearId === plan.schoolYearId)
  const blocker = plan ? acceptBlocker(plan.rows) : null
  const students = plan ? newRows(plan.rows) : []
  const title = submissionIds.length === 1 ? `Accept ${plan?.rows[0]?.name ?? '…'}` : `Accept ${submissionIds.length} children`

  return (
    <>
      <ModalHeader title={title} subtitle="Adds the child as a student with their family’s details, and marks the response accepted." />
      <ModalBody>
        {problem && (
          <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <p>{problem}</p>
            {!plan && <button type="button" onClick={() => void read()} className="cursor-pointer font-medium underline">Try again</button>}
          </div>
        )}
        {!plan && !problem && <p role="status" className="py-10 text-center text-sm text-slate-500">Checking who is a student already…</p>}
        {plan && options && (
          <>
            <div>
              <label htmlFor="accept-year" className="mb-1.5 block text-sm font-medium text-slate-700">School year</label>
              {plan.years.length > 1 ? (
                <select id="accept-year" value={plan.schoolYearId} disabled={saving} onChange={(e) => { setDecisions({}); setMatches({}); setYearId(e.target.value) }} className={`${selectClass} sm:w-72`}>
                  {plan.years.map((y) => <option key={y.schoolYearId} value={y.schoolYearId}>{y.label}{y.isActive ? ' (now)' : ''}</option>)}
                </select>
              ) : (
                <p className="text-sm text-slate-900">{year?.label} <span className="text-slate-500">· To accept for next year, start it first in School Settings.</span></p>
              )}
            </div>

            {plan.mapping.missing.length > 0 ? (
              <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-500" />
                <p>
                  No question on this form is matched to the student’s {plan.mapping.missing.join(' and ').toLowerCase()}.{' '}
                  <button type="button" onClick={onSetUp} className="cursor-pointer font-medium underline">Choose the question</button>
                </p>
              </div>
            ) : plan.mapping.isSuggested && (
              <p className="text-sm text-slate-600">
                SchoolMule matched the form’s questions to the student’s file by their names. Check what goes on the file below.{' '}
                <button type="button" onClick={onSetUp} className="cursor-pointer font-medium text-cyan-700 hover:underline">Change the matches</button>
              </p>
            )}

            <ul aria-busy={reading} className={`divide-y divide-line rounded-2xl border border-line transition-opacity ${reading ? 'opacity-60' : ''}`}>
              {plan.rows.map((row) => <ChildRow key={row.submissionId} row={row} open={plan.rows.length <= 3} withClasses={options.autoEnroll} disabled={saving || reading} onChoose={(c) => choose(row, c)} />)}
            </ul>

            {students.length > 0 && (
              <fieldset disabled={saving} className="space-y-2.5">
                <legend className="mb-2 text-sm font-semibold text-slate-900">Also</legend>
                <Tick checked={options.autoEnroll} onChange={(autoEnroll) => setOptions({ ...options, autoEnroll })} label={students.length === 1 ? 'Put them in their grade’s classes' : 'Put each child in their grade’s classes'} />
                <Tick checked={options.homeroom} onChange={(homeroom) => setOptions({ ...options, homeroom })} label="Give them their grade’s homeroom teacher" note={students.some((r) => !r.hasHomeroom) ? 'Where a grade has one homeroom teacher.' : undefined} />
                {plan.canInvite ? (
                  <Tick checked={options.invite} onChange={(invite) => setOptions({ ...options, invite })} label="Invite the parents to SchoolMule" note="Each parent with an email gets one now, to set a password." />
                ) : year && !year.isActive && (
                  <p className="text-sm text-slate-500">Parents can be invited once {year.label} is your current school year.</p>
                )}
              </fieldset>
            )}
          </>
        )}
      </ModalBody>
      <ModalFooter>
        {plan && blocker && !reading && <p className="mr-auto text-sm text-slate-600">{blocker}</p>}
        <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="button" loading={saving} disabled={!plan || reading || blocker !== null} onClick={() => void save()}>{plan ? acceptLabel(plan.rows) : 'Accept'}</Button>
      </ModalFooter>
    </>
  )
}

function Tick({ checked, onChange, label, note }: { checked: boolean; onChange: (on: boolean) => void; label: string; note?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-cyan-600" />
      <span>{label}{note && <span className="block text-slate-500">{note}</span>}</span>
    </label>
  )
}

function ChildRow({ row, open, withClasses, disabled, onChoose }: { row: AcceptRow; open: boolean; withClasses: boolean; disabled: boolean; onChoose: (choice: string) => void }) {
  const choice = choiceOf(row)
  const lines = row.action === 'create' ? row.lines : row.fills
  const joins = row.action === 'create' || row.action === 'update'
  const warn = row.action === 'ask' || row.action === 'error'
  return (
    <li className="px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 text-sm text-slate-600">
          <bdi className="font-medium text-slate-900">{row.name}</bdi>{row.grade && ` · ${gradeLabel(row.grade)}`}
        </p>
        <select
          aria-label={`What to do with ${row.name}`}
          value={choice}
          disabled={disabled}
          onChange={(e) => onChoose(e.target.value)}
          className={`min-h-10 w-full cursor-pointer rounded-lg border bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-accent sm:w-72 ${row.action === 'ask' ? 'border-amber-400' : 'border-slate-200'}`}
        >
          {choice === '' && <option value="" disabled>Choose…</option>}
          {choicesFor(row).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>
      <p className={`mt-1 text-sm ${warn ? 'text-amber-800' : 'text-slate-500'}`}>{row.reason}{withClasses && joins && ` ${classesLine(row)}.`}</p>
      {joins && (lines.length > 0 || row.guardians.length > 0) && (
        <details open={open || row.action === 'update'} className="mt-2 text-sm">
          <summary className="cursor-pointer font-medium text-slate-600 hover:text-slate-900">What goes on the file</summary>
          <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {lines.map((l) => (
              <div key={l.label} className="min-w-0">
                <dt className="text-slate-500">{l.label}</dt>
                <dd className="break-words text-slate-900"><bdi>{l.value}</bdi></dd>
              </div>
            ))}
            {row.guardians.map((g, i) => (
              <div key={`g${i}`} className="min-w-0">
                <dt className="text-slate-500">{g.relation || 'Guardian'}</dt>
                <dd className="break-words text-slate-900"><bdi>{g.name}</bdi>{[g.email, g.phone].filter(Boolean).map((v) => <span key={v} className="block text-slate-600">{v}</span>)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  )
}

/** Invitations, ten at a time while the dialog stays open. */
function useInvites(onBusy: (busy: boolean) => void) {
  const [going, setGoing] = useState<number | null>(null)
  const [sent, setSent] = useState<{ text: string; bad: boolean } | null>(null)
  const send = async (people: AcceptInvite[]) => {
    const all = people.map((p) => p.email)
    const results: { status: ParentInviteStatus }[] = []
    let why = ''
    setSent(null)
    setGoing(0)
    onBusy(true)
    try {
      for (const some of chunk(all, ON_FILE_AT_ONCE)) {
        results.push(...(await inviteParentsOnFile(some)).data.results)
        setGoing(results.length)
        if (results.some((r) => r.status === 'full')) break
      }
    } catch (err) {
      why = failureText(err, 'Something went wrong on our side.')
    }
    const { text, bad } = onFileDone(results, all.length - results.length)
    setSent({ text: why ? `${why} ${text}` : text, bad: bad || why !== '' })
    setGoing(null)
    onBusy(false)
  }
  return { going, sent, send }
}

/** What was done, and how the invitations go. */
function AcceptedStep({ done, invite, invites, onClose }: { done: AcceptDone; invite: boolean; invites: ReturnType<typeof useInvites>; onClose: () => void }) {
  const said = acceptDone(done.results, done.enrolled)
  const people = invitable(done.invite)
  const blocked = done.invite.filter((p) => p.blocked)
  const { going, sent } = invites

  const note = (bad: boolean) => `rounded-lg px-4 py-2.5 text-sm font-medium ${bad ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`
  const stopped = done.results.filter((r) => r.action === 'error')

  return (
    <>
      <ModalHeader title="Accepted" />
      <ModalBody>
        <p role={said.bad ? 'alert' : 'status'} className={note(said.bad)}>{said.text}</p>
        {stopped.length > 0 && (
          <ul className="divide-y divide-line border-y border-line text-sm">
            {stopped.map((r) => <li key={r.submissionId} className="py-2.5"><bdi className="font-medium text-slate-900">{r.name}</bdi> <span className="text-slate-600">{r.reason}</span></li>)}
          </ul>
        )}
        {going !== null && <p role="status" className="text-sm text-slate-600">Inviting parents: {going} of {people.length} done. Keep this open.</p>}
        {sent && <p role={sent.bad ? 'alert' : 'status'} className={note(sent.bad)}>{sent.text}</p>}
        {invite && done.invite.length === 0 && <p className="text-sm text-slate-600">There was no parent to invite: everyone with an email is on SchoolMule already, or no email is on file.</p>}
        {invite && blocked.length > 0 && (
          <section aria-labelledby="accept-blocked">
            <h3 id="accept-blocked" className="text-sm font-semibold text-slate-900">Couldn’t be invited</h3>
            <ul className="mt-1 divide-y divide-line border-y border-line text-sm">
              {blocked.map((p) => (
                <li key={p.email} className="break-words py-2.5">
                  <bdi className="font-medium text-slate-900">{p.name}</bdi> <span className="text-slate-600">{p.email}</span>
                  {p.blocked && <span className="block text-amber-800">{blockedText(p.blocked)}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {!invite && !sent && going === null && people.length > 0 && (
          <p className="text-sm text-slate-600">
            {people.length === 1 ? `${people[0].name} isn’t on SchoolMule yet.` : `${people.length} parents aren’t on SchoolMule yet.`}{' '}
            <button type="button" onClick={() => void invites.send(people)} className="cursor-pointer font-medium text-cyan-700 hover:underline">Invite {people.length === 1 ? 'them' : 'them all'} now</button>
          </p>
        )}
      </ModalBody>
      <ModalFooter>
        <Button type="button" disabled={going !== null} onClick={onClose}>Done</Button>
      </ModalFooter>
    </>
  )
}

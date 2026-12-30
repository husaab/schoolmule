// src/components/observe/schools/AgreedBillingForms.tsx
// Observe → Schools → Plan, for a school that was here before plans: start
// billing it at the price agreed with it, change what is to come, stop, and
// hold it to paying or not. What can't be taken back asks for the school's code.
'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { DialogEnd } from '@/components/billing/BillingSection'
import { Button, ConfirmBody, Field, inputClass, ModalBody, ModalHeader } from '@/components/shared/modalKit'
import { draftOf, firstOpenMonth, freshDraft, isRunning, monthName, readDraft, thisMonth, type DraftTerm } from '@/lib/agreedPlan'
import { editBillingTerms, setBillingEnforced, startBilling, stopBilling } from '@/services/observeSchoolsService'
import type { AgreedTerm, ObserveSchoolBilling } from '@/services/types/billing'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'
import ScheduleEditor, { SchoolReads } from './ScheduleEditor'

export interface FormProps {
  school: ObserveSchool
  billing: ObserveSchoolBilling
  onClose: () => void
  onChanged: () => void
}

/** Runs one change: closes when it worked, and says why, in the dialog, when it didn't. */
function useAgreedChange({ onClose, onChanged }: Pick<FormProps, 'onClose' | 'onChanged'>) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const run = async (call: () => Promise<unknown>, done: string) => {
    setSaving(true)
    setProblem(null)
    try {
      await call()
      notify(done, 'success')
      onChanged()
      onClose()
    } catch (err) {
      setProblem(err instanceof Error && err.message ? err.message : "It couldn't be saved. Try again.")
      setSaving(false)
      // It may have been done, or be something else by now: the list behind shows which.
      onChanged()
    }
  }
  return { saving, problem, run }
}

const Form = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => (
  <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>{children}</form>
)

/** The buttons, with why the last press came to nothing right above them: these dialogs are longer than a phone. */
const End = ({ problem, children }: { problem: string | null; children: ReactNode }) => (
  <DialogEnd failure={problem ? { text: problem, fix: null, stale: false } : null}>{children}</DialogEnd>
)

/** The first thing that is wrong with the schedule, with its month: its row may be out of sight. */
export function toFix(rows: readonly DraftTerm[], problems: Record<string, string>): string | null {
  const row = [...rows].sort((a, b) => a.from.localeCompare(b.from)).find((r) => problems[r.id])
  return row ? `${monthName(row.from)}: ${problems[row.id]}` : (problems.all ?? null)
}

/** The code, typed: asked for where a slip would charge a school or stop its plan. */
function TypeCode({ code, value, onChange }: { code: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={`Type ${code} to confirm`} htmlFor="agreed-code">
      <input id="agreed-code" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} />
    </Field>
  )
}

export function StartBillingForm({ school, onClose, onChanged }: FormProps) {
  const { saving, problem, run } = useAgreedChange({ onClose, onChanged })
  const [now] = useState(() => new Date())
  const [rows, setRows] = useState<DraftTerm[]>(() => freshDraft(now))
  const [typed, setTyped] = useState('')
  const [tried, setTried] = useState(false)
  const { terms, problems } = readDraft(rows, { now })

  const submit = () => {
    setTried(true)
    if (terms) void run(() => startBilling(school.code, terms), `Billing is started for ${school.name}`)
  }
  return (
    <Form onSubmit={submit}>
      <ModalHeader title="Start billing this school" subtitle={school.name} />
      <ModalBody>
        <ScheduleEditor rows={rows} onChange={setRows} problems={shownProblems(rows, problems, tried)} first={thisMonth(now)} now={now} disabled={saving} />
        <SchoolReads terms={terms} now={now} />
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>Its full administrators get an email, and are asked for a card on Plan and billing. Nobody else at the school hears of it.</li>
          <li>Nothing is charged before there is a card. Then each month is charged on the 1st.</li>
          <li>Months before the card is added are not charged. You can invoice those in Stripe.</li>
          <li>The school is never made read-only for not paying, unless you turn that on.</li>
        </ul>
        <TypeCode code={school.code} value={typed} onChange={setTyped} />
      </ModalBody>
      <End problem={(tried && toFix(rows, problems)) || problem}>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={typed.trim() !== school.code}>Start billing</Button>
      </End>
    </Form>
  )
}

/** A price nobody has typed yet isn't a mistake before they press the button. */
const shownProblems = (rows: readonly DraftTerm[], problems: Record<string, string>, tried: boolean): Record<string, string> =>
  tried ? problems : Object.fromEntries(Object.entries(problems).filter(([id]) => { const row = rows.find((r) => r.id === id); return !row?.billed || row.dollars.trim() !== '' }))

const sameTerms = (a: readonly AgreedTerm[] | null, b: readonly AgreedTerm[] | null): boolean => JSON.stringify(a) === JSON.stringify(b)

export function ScheduleForm({ school, billing, onClose, onChanged }: FormProps) {
  const { saving, problem, run } = useAgreedChange({ onClose, onChanged })
  const [now] = useState(() => new Date())
  const [rows, setRows] = useState<DraftTerm[]>(() => draftOf(billing, now))
  const [tried, setTried] = useState(false)
  const first = firstOpenMonth(billing, now)
  const { terms, problems } = readDraft(rows, { now, first })

  const submit = () => {
    setTried(true)
    if (terms) void run(() => editBillingTerms(school.code, terms), `${school.name}'s schedule is changed`)
  }
  return (
    <Form onSubmit={submit}>
      <ModalHeader title="Edit schedule" subtitle={school.name} />
      <ModalBody>
        {isRunning(billing) && <p className="text-sm text-slate-600">{monthName(thisMonth(now))} and what is before it can’t change. A new price counts from {monthName(first)} or later.</p>}
        <ScheduleEditor rows={rows} onChange={setRows} problems={shownProblems(rows, problems, tried)} first={first} now={now} disabled={saving} />
        <SchoolReads terms={terms} now={now} />
      </ModalBody>
      <End problem={(tried && toFix(rows, problems)) || problem}>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={terms !== null && sameTerms(terms, billing.terms)}>Save schedule</Button>
      </End>
    </Form>
  )
}

export function StopBillingForm({ school, onClose, onChanged }: FormProps) {
  const { saving, problem, run } = useAgreedChange({ onClose, onChanged })
  const [typed, setTyped] = useState('')
  const sure = typed.trim() === school.code
  return (
    <Form onSubmit={() => { if (sure) void run(() => stopBilling(school.code), `Billing is stopped for ${school.name}`) }}>
      <ModalHeader title="Stop billing this school?" subtitle={school.name} icon={ExclamationTriangleIcon} tone="danger" />
      <ModalBody>
        <ConfirmBody
          consequences={{
            title: 'What happens',
            items: [
              'Its plan is cancelled at once, and its schedule is gone',
              'Its card isn’t charged any more, and its Plan and billing page goes away',
              'Money already taken stays taken. Give it back in Stripe if you want to',
              'An invoice it still owes stays open in Stripe: void it or collect it there',
            ],
          }}
        >
          The school goes back to not being billed, and keeps everything it has in SchoolMule.
        </ConfirmBody>
        <TypeCode code={school.code} value={typed} onChange={setTyped} />
      </ModalBody>
      <End problem={problem}>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="danger" loading={saving} disabled={!sure}>Stop billing</Button>
      </End>
    </Form>
  )
}

export function EnforceForm({ school, billing, onClose, onChanged }: FormProps) {
  const { saving, problem, run } = useAgreedChange({ onClose, onChanged })
  const on = billing.enforced === true
  return (
    <Form onSubmit={() => void run(() => setBillingEnforced(school.code, !on), on ? `${school.name} is no longer made read-only for not paying` : `${school.name} is now held to paying`)}>
      <ModalHeader title={on ? 'Turn enforcement off?' : 'Turn enforcement on?'} subtitle={school.name} icon={ExclamationTriangleIcon} tone="warning" />
      <ModalBody>
        {on ? (
          <ConfirmBody>Whatever happens to its payments, the school is not made read-only. If it is read-only now, it works again at once.</ConfirmBody>
        ) : (
          <ConfirmBody tone="warning" consequences={{ title: 'Its full administrators are told by when', items: ['It counts for a missing card too, not only for a payment that failed', 'The seven days start today at the earliest'] }}>
            With this on, the school becomes read-only 7 days after a missed payment, like new schools.
          </ConfirmBody>
        )}
      </ModalBody>
      <End problem={problem}>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant={on ? 'primary' : 'warning'} loading={saving}>{on ? 'Turn it off' : 'Turn it on'}</Button>
      </End>
    </Form>
  )
}

'use client'

// The office's window for one person's day: every tap with its time and
// what became of it (refused, changed, removed), and the three fixes, each
// with a reason: add a missed tap, change a tap's time (or kind), remove
// one. Nothing is overwritten: a fix is a new row and the original stays,
// greyed, in this list and the export.

import { useEffect, useState } from 'react'
import { ClockIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { ModalHeader, ModalBody, ModalFooter, Field, FieldRow, Button, inputClass, selectClass } from '@/components/shared/modalKit'
import { addOfficeTap, changeOfficeTap, getPersonCheckInDay, removeOfficeTap } from '@/services/staffCheckInService'
import type { BoardPerson, CheckInAction, CheckInTap, PersonDay } from '@/services/types/staffCheckIn'
import { ACTION_LABEL, clockTime, dayLabel, durationLabel, inputTime, lateLabel, seenLine, tapDetail } from '@/lib/staffCheckIn'
import { useNotificationStore } from '@/store/useNotificationStore'

type Form =
  | { kind: 'add' }
  | { kind: 'change'; tap: CheckInTap }
  | { kind: 'remove'; tap: CheckInTap }

interface Props {
  /** The row opened from the list; null when closed. */
  target: { person: BoardPerson; date: string } | null
  onClose: () => void
  /** A fix was saved: the list (and pay records) changed. */
  onChanged: () => void
}

const ACTIONS: { value: CheckInAction; label: string }[] = [
  { value: 'in', label: 'Check in' },
  { value: 'out', label: 'Check out' },
  { value: 'absent', label: 'Absent' },
]

export default function FixDayModal({ target, onClose, onChanged }: Props) {
  // Keyed on the row, so another person or day starts fresh.
  return (
    <Modal isOpen={!!target} onClose={onClose} size="lg">
      {target && <FixDayBody key={`${target.person.userId}|${target.date}`} target={target} onClose={onClose} onChanged={onChanged} />}
    </Modal>
  )
}

function FixDayBody({ target, onClose, onChanged }: Props & { target: NonNullable<Props['target']> }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [day, setDay] = useState<PersonDay>({ date: target.date, today: target.date, person: target.person })
  const [form, setForm] = useState<Form | null>(null)
  const [action, setAction] = useState<CheckInAction>('in')
  const [time, setTime] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // The row may be a moment old: read the day again.
  useEffect(() => {
    getPersonCheckInDay(target.person.userId, target.date)
      .then(setDay)
      .catch(() => {})
  }, [target.person.userId, target.date])

  const open = (next: Form) => {
    setForm(next)
    setProblem(null)
    setReason('')
    if (next.kind === 'add') {
      setAction(day.person.summary.status === 'in' ? 'out' : 'in')
      setTime(day.person.expected.time ?? '08:30')
    } else {
      setAction(next.tap.action)
      setTime(inputTime(next.tap.at))
    }
  }

  const save = async () => {
    if (!form) return
    if (!reason.trim()) {
      setProblem('Say why, so the change is clear later.')
      return
    }
    setSaving(true)
    setProblem(null)
    try {
      const next =
        form.kind === 'add'
          ? await addOfficeTap({ userId: target.person.userId, date: target.date, action, time, reason: reason.trim() })
          : form.kind === 'change'
            ? await changeOfficeTap(form.tap.id, { time, action, reason: reason.trim() })
            : await removeOfficeTap(form.tap.id, reason.trim())
      setDay(next)
      setForm(null)
      notify(form.kind === 'add' ? 'Tap added' : form.kind === 'change' ? 'Tap changed' : 'Tap removed', 'success')
      onChanged()
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const { person } = day
  const s = person.summary
  const facts = [
    person.expected.label ? `Expected ${person.expected.label} (${person.expected.ruleLabel.toLowerCase()})` : 'No start time',
    s.checkedInAt ? lateLabel(s.minutesLate) : null,
    s.minutesAtSchool ? `${durationLabel(s.minutesAtSchool)} at school` : null,
    person.payStatus ? `Pay record: ${person.payStatus === 'PRESENT' ? 'present' : 'absent'}` : null,
  ].filter(Boolean)

  return (
    <>
      <ModalHeader title={person.name} subtitle={`${dayLabel(target.date)} · check-ins`} icon={ClockIcon} />
      <ModalBody>
        <div className="space-y-1">
          <p className="text-sm text-slate-600">{facts.join(' · ')}</p>
          {person.seen && <p className="text-sm text-slate-500">{seenLine(person.seen)} to {clockTime(person.seen.lastSeen)}</p>}
          {s.absentNote && <p className="text-sm text-slate-500">Their note: {s.absentNote}</p>}
        </div>

        {s.taps.length > 0 ? (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100" aria-label="Taps">
            {s.taps.map((t) => {
              const live = t.state === 'counted'
              return (
                <li key={t.id} className="flex items-start gap-3 px-4 py-2.5">
                  <span className={`w-20 flex-shrink-0 pt-0.5 text-sm tabular-nums ${live ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                    {clockTime(t.at)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${live ? 'text-slate-800' : 'text-slate-400'}`}>
                      {t.state === 'refused' ? `Tried to ${t.action === 'in' ? 'check in' : 'check out'}` : ACTION_LABEL[t.action]}
                      <span className="ml-2 text-xs text-slate-400">{t.source === 'office' ? 'office' : t.source}</span>
                    </p>
                    {tapDetail(t) && <p className="text-xs text-slate-500">{tapDetail(t)}</p>}
                  </div>
                  {live && (
                    <div className="flex flex-shrink-0 gap-1">
                      <button type="button" onClick={() => open({ kind: 'change', tap: t })} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer" aria-label={`Change the ${clockTime(t.at)} tap`}>
                        <PencilSquareIcon className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => open({ kind: 'remove', tap: t })} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer" aria-label={`Remove the ${clockTime(t.at)} tap`}>
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">No taps this day.</p>
        )}

        {form ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <p className="text-sm font-medium text-slate-800">
              {form.kind === 'add' ? 'Add a tap' : form.kind === 'change' ? `Change the ${clockTime(form.tap.at)} tap` : `Remove the ${clockTime(form.tap.at)} tap`}
            </p>
            {form.kind !== 'remove' && (
              <FieldRow>
                <Field label="Tap" htmlFor="fix-action">
                  <select id="fix-action" value={action} onChange={(e) => setAction(e.target.value as CheckInAction)} className={selectClass}>
                    {ACTIONS.map((a) => (
                      <option key={a.value} value={a.value}>{a.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Time" htmlFor="fix-time">
                  <input id="fix-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} required />
                </Field>
              </FieldRow>
            )}
            <Field label="Reason" htmlFor="fix-reason" required hint="Kept with the change and shown in the export.">
              <input
                id="fix-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                placeholder={form.kind === 'remove' ? 'e.g. Tapped by mistake' : 'e.g. Forgot to check out'}
                className={inputClass}
                autoFocus
              />
            </Field>
            {problem && <p className="text-sm text-rose-600" role="alert">{problem}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
              <Button variant={form.kind === 'remove' ? 'danger' : 'primary'} loading={saving} onClick={save}>
                {form.kind === 'add' ? 'Add tap' : form.kind === 'change' ? 'Save change' : 'Remove tap'}
              </Button>
            </div>
          </div>
        ) : null}
      </ModalBody>
      <ModalFooter>
        {!form && (
          <Button variant="secondary" onClick={() => open({ kind: 'add' })} className="mr-auto">
            <PlusIcon className="h-4 w-4" />
            Add a tap
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>Done</Button>
      </ModalFooter>
    </>
  )
}

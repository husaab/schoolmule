'use client'

// One date's own bells: none at all, or a list that starts as that weekday's.

import { useState } from 'react'
import { CalendarDaysIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { saveBellDay } from '@/services/bellService'
import { addDays, isoDayOf } from '@/lib/bells/clock'
import { fromInputTime, shortDate, toInputTime } from '@/lib/bells/format'
import { DEFAULT_SOUND } from '@/lib/bells/sounds'
import type { DayBell } from '@/lib/bells/types'
import type { BellDay, BellsPage } from '@/services/types/bells'
import { FormError, messageOf } from './parts'

type Row = { key: number; time: string; label: string; sound: string; ringSeconds: number | null }
let rowKey = 0
const rowOf = (b: DayBell): Row => ({ key: (rowKey += 1), time: toInputTime(b.timeMin), label: b.label, sound: b.sound, ringSeconds: b.ringSeconds })

export default function DayChangeModal({ page, day, onSaved, onClose }: {
  page: BellsPage
  /** The change to edit. null: a new one. */
  day: BellDay | null
  onSaved: (message: string) => void
  onClose: () => void
}) {
  const usual = (date: string): Row[] =>
    page.bells.filter((b) => b.enabled && b.days.includes(isoDayOf(date))).sort((a, b) => a.timeMin - b.timeMin).map(rowOf)

  const [date, setDate] = useState(day?.date ?? page.today)
  const [silent, setSilent] = useState(day?.silent ?? false)
  const [rows, setRows] = useState<Row[]>(() => (day && !day.silent ? day.bells.map(rowOf) : usual(day?.date ?? page.today)))
  /** Once a bell here has been changed, choosing another date keeps it. */
  const [touched, setTouched] = useState(false)
  const [note, setNote] = useState(day?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const closed = page.closed.find((c) => c.date === date)
  const already = !day && page.days.some((d) => d.date === date)

  const pickDate = (next: string) => {
    setDate(next)
    if (next && !touched) setRows(usual(next))
  }
  const edit = (next: (all: Row[]) => Row[]) => {
    setTouched(true)
    setRows(next)
  }
  const change = (key: number, part: Partial<Row>) => edit((all) => all.map((r) => (r.key === key ? { ...r, ...part } : r)))

  const save = async () => {
    if (!date) return setError('Choose a date.')
    const bells: DayBell[] = []
    if (!silent) {
      if (rows.length === 0) return setError('Add at least one bell, or choose “No bells”.')
      for (const r of rows) {
        const timeMin = fromInputTime(r.time)
        if (timeMin === null) return setError('Choose a time for every bell.')
        bells.push({ timeMin, label: r.label.trim(), sound: r.sound, ringSeconds: r.ringSeconds })
      }
    }
    setBusy(true)
    setError('')
    try {
      await saveBellDay(date, silent ? { silent: true, note } : { silent: false, bells, note })
      onSaved(`${shortDate(date)} saved`)
      onClose()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  const choice = (on: boolean) =>
    `flex-1 cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
      on ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
    }`

  return (
    <Modal isOpen onClose={onClose} size="lg" closeOnEscape ariaLabel="Change one day">
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <ModalHeader title="Change one day" subtitle="Other days stay the same." icon={CalendarDaysIcon} />
        <ModalBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Date" htmlFor="bell-date">
              <input id="bell-date" type="date" className={inputClass} value={date} min={page.today} max={addDays(page.today, 365)} disabled={Boolean(day)} onChange={(e) => pickDate(e.target.value)} />
            </Field>
            <Field label="Note" htmlFor="bell-note">
              <input id="bell-note" className={inputClass} value={note} maxLength={120} placeholder="Early dismissal (optional)" onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
          {closed && (
            <p className="rounded-xl border border-amber-100 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
              The calendar marks this day closed ({closed.title}). Bells you save here will still ring.
            </p>
          )}
          {already && (
            <p className="rounded-xl border border-amber-100 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">This day already has a change. Saving replaces it.</p>
          )}
          <div className="flex gap-2" role="group" aria-label="Bells on this day">
            <button type="button" aria-pressed={!silent} className={choice(!silent)} onClick={() => setSilent(false)}>These bells</button>
            <button type="button" aria-pressed={silent} className={choice(silent)} onClick={() => setSilent(true)}>No bells</button>
          </div>
          {!silent && (
            <div>
              {rows.length === 0 && <p className="mb-2 text-sm text-slate-500">No bells on this day yet.</p>}
              <ul className="space-y-2">
                {rows.map((r) => (
                  <li key={r.key} className="flex items-center gap-2">
                    <input type="time" aria-label="Time" className={`${inputClass} max-w-36 tabular-nums`} value={r.time} onChange={(e) => change(r.key, { time: e.target.value })} />
                    <input aria-label="Label" className={inputClass} value={r.label} maxLength={60} placeholder="Label (optional)" onChange={(e) => change(r.key, { label: e.target.value })} />
                    <button
                      type="button"
                      aria-label={`Remove the ${r.time || 'new'} bell`}
                      onClick={() => edit((all) => all.filter((x) => x.key !== r.key))}
                      className="shrink-0 cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                    >
                      <XMarkIcon className="h-5 w-5" />
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => edit((all) => [...all, { key: (rowKey += 1), time: '', label: '', sound: all[0]?.sound ?? DEFAULT_SOUND, ringSeconds: all.length > 0 ? all[0].ringSeconds : 5 }])}
                className="mt-2 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50"
              >
                <PlusIcon className="h-4 w-4" /> Add a time
              </button>
            </div>
          )}
          <FormError>{error}</FormError>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Save</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

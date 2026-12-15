'use client'

// Staff Attendance → Export check-in times: a range of days as an Excel
// file (a Days sheet and an Every tap sheet) or one of them as a CSV. The
// range starts on the pay period on screen (the month so far without one).

import { useState } from 'react'
import { TableCellsIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { ModalHeader, ModalBody, ModalFooter, Field, FieldRow, Button, inputClass } from '@/components/shared/modalKit'
import { downloadCheckInExport } from '@/services/staffCheckInService'
import { shiftDay } from '@/lib/staffCheckIn'
import { useNotificationStore } from '@/store/useNotificationStore'

interface Props {
  isOpen: boolean
  onClose: () => void
  /** Today, 'YYYY-MM-DD'. */
  today: string
  /** The pay period on screen, if the school has a pay schedule. */
  period: { startDate: string; endDate: string } | null
}

type Format = 'xlsx' | 'days' | 'taps'

const FORMATS: { value: Format; label: string; hint: string }[] = [
  { value: 'xlsx', label: 'Excel', hint: 'Two sheets: one row per person per day, and every tap.' },
  { value: 'days', label: 'CSV: days', hint: 'One row per person per day.' },
  { value: 'taps', label: 'CSV: every tap', hint: 'One row per tap, refused tries and office fixes included.' },
]

export default function CheckInExportModal({ isOpen, onClose, today, period }: Props) {
  // The body mounts each time the window opens, so the range starts over.
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <ExportBody onClose={onClose} today={today} period={period} />
    </Modal>
  )
}

function ExportBody({ onClose, today, period }: Omit<Props, 'isOpen'>) {
  const notify = useNotificationStore((s) => s.showNotification)
  const monthStart = `${today.slice(0, 7)}-01`
  const lastMonthStart = `${shiftDay(monthStart, -1).slice(0, 7)}-01`
  const presets = [
    ...(period ? [{ label: 'Pay period', from: period.startDate, to: period.endDate > today ? today : period.endDate }] : []),
    { label: 'This month', from: monthStart, to: today },
    { label: 'Last month', from: lastMonthStart, to: shiftDay(monthStart, -1) },
  ]
  const [from, setFrom] = useState(presets[0].from)
  const [to, setTo] = useState(presets[0].to)
  const [format, setFormat] = useState<Format>('xlsx')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const download = async () => {
    if (!from || !to || to < from) {
      setProblem('Pick a start and an end after it.')
      return
    }
    setBusy(true)
    setProblem(null)
    try {
      await downloadCheckInExport({ from, to, format: format === 'xlsx' ? 'xlsx' : 'csv', sheet: format === 'xlsx' ? undefined : format })
      notify('Check-in times downloaded', 'success')
      onClose()
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Could not export the check-in times. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ModalHeader title="Export check-in times" subtitle="Real arrival and leaving times, for a spreadsheet" icon={TableCellsIcon} />
      <ModalBody>
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => {
            const on = p.from === from && p.to === to
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => { setFrom(p.from); setTo(p.to) }}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium cursor-pointer ${on ? 'border-cyan-300 bg-cyan-50 text-cyan-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                {p.label}
              </button>
            )
          })}
        </div>
        <FieldRow>
          <Field label="From" htmlFor="export-from">
            <input id="export-from" type="date" max={today} value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </Field>
          <Field label="To" htmlFor="export-to">
            <input id="export-to" type="date" max={today} min={from} value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </Field>
        </FieldRow>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium text-slate-700">File</legend>
          {FORMATS.map((f) => (
            <label key={f.value} className={`flex cursor-pointer gap-3 rounded-xl border px-4 py-2.5 ${format === f.value ? 'border-cyan-300 bg-cyan-50/50' : 'border-slate-200'}`}>
              <input type="radio" name="export-format" checked={format === f.value} onChange={() => setFormat(f.value)} className="mt-0.5 accent-cyan-600" />
              <span>
                <span className="block text-sm font-medium text-slate-800">{f.label}</span>
                <span className="block text-xs text-slate-500">{f.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-xs text-slate-400">Pay stays as hours per day. These times are for checking arrivals and leaving.</p>
        {problem && <p className="text-sm text-rose-600" role="alert">{problem}</p>}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button loading={busy} onClick={download}>Download</Button>
      </ModalFooter>
    </>
  )
}

'use client'

// The log of a range of days as a spreadsheet.

import { useId, useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { shiftDay } from '@/lib/attendanceRoll'
import { downloadSignIns } from '@/services/attendanceService'

function Form({ today, onClose }: { today: string; onClose: () => void }) {
  const id = useId()
  const [from, setFrom] = useState(shiftDay(today, -30))
  const [to, setTo] = useState(today)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const save = async () => {
    if (!from || !to) return setProblem('Pick both days.')
    if (to < from) return setProblem('The last day can’t be before the first.')
    if (shiftDay(from, 399) < to) return setProblem('Pick a school year at most.')
    setBusy(true)
    setProblem(null)
    try {
      await downloadSignIns(from, to)
      onClose()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The list could not be exported.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <ModalHeader title="Export arrivals and pickups" subtitle="A CSV file, which opens in Excel and Google Sheets." />
      <ModalBody>
        <FieldRow>
          <Field label="From" htmlFor={`${id}-from`}>
            <input id={`${id}-from`} type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </Field>
          <Field label="To" htmlFor={`${id}-to`}>
            <input id={`${id}-to`} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </Field>
        </FieldRow>
        {problem && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{problem}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={busy}>Export</Button>
      </ModalFooter>
    </form>
  )
}

export default function ExportSignInsModal({ open, today, onClose }: { open: boolean; today: string; onClose: () => void }) {
  return (
    <Modal isOpen={open} onClose={onClose} size="md" ariaLabel="Export arrivals and pickups">
      {open && <Form today={today} onClose={onClose} />}
    </Modal>
  )
}

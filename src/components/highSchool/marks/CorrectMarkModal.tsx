'use client'
// Corrects one student's locked marks. What they were, why they changed and
// who changed them stay with the record.

import { useState } from 'react'
import { LockOpenIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { correctionInput, entryOf, markProblem, type MarkEntry } from '@/lib/courseMarks'
import { correctMark } from '@/services/highSchoolService'
import type { MarkSheet, MarkSheetStudent } from '@/services/types/highSchool'
import { wordsOf } from '../words'
import MarkFields from './MarkFields'

interface CorrectMarkModalProps {
  student: MarkSheetStudent | null
  final: boolean
  onClose: () => void
  onSaved: (sheet: MarkSheet) => void
}

function CorrectForm({ student, final, onClose, onSaved }: CorrectMarkModalProps & { student: MarkSheetStudent }) {
  // A locked mark is whatever was reported, typed or from the gradebook.
  const [before] = useState<MarkEntry>(() => ({ ...entryOf(student), mark: student.markCode ?? String(student.mark ?? '') }))
  const [entry, setEntry] = useState(before)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const change = correctionInput(before, entry)
  const ready = change && !markProblem(entry.mark) && entry.mark.trim() !== '' && reason.trim().length >= 5

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready || !student.resultId) return
    setBusy(true)
    setError(null)
    try {
      onSaved(await correctMark(student.resultId, { ...change, reason: reason.trim() }))
    } catch (err) {
      setError(wordsOf(err, "The correction couldn't be saved. Try again."))
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save}>
      <ModalHeader title={`Correct ${student.name}’s marks`} subtitle={final ? 'This is their permanent record. A new final mark can also give or take away the credit.' : 'What it was stays on file with your reason.'} icon={LockOpenIcon} />
      <ModalBody>
        <MarkFields student={student} entry={entry} onChange={(patch) => setEntry((was) => ({ ...was, ...patch }))} disabled={busy} locked />
        <Field label="Why it is changing" htmlFor="correct-reason" required hint="Kept with the record. At least a few words.">
          <input id="correct-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={inputClass} placeholder="e.g. The exam was marked again" />
        </Field>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{error}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={busy} disabled={!ready}>Save the correction</Button>
      </ModalFooter>
    </form>
  )
}

export default function CorrectMarkModal(props: CorrectMarkModalProps) {
  return (
    <Modal isOpen={props.student !== null} onClose={props.onClose} size="4xl">
      {props.student && <CorrectForm key={props.student.attemptId} {...props} student={props.student} />}
    </Modal>
  )
}

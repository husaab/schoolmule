'use client'
// The office adds the marks of one student who joined after the class's sheet
// was locked. Theirs are locked at once; nobody else's change.

import { useState } from 'react'
import { UserPlusIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { entryInput, entryOf, markProblem, type MarkEntry } from '@/lib/courseMarks'
import { addLateMarks } from '@/services/highSchoolService'
import type { MarkSheet, MarkSheetStudent } from '@/services/types/highSchool'
import { wordsOf } from '../words'
import MarkFields from './MarkFields'

interface LateMarksModalProps {
  student: MarkSheetStudent | null
  sheet: MarkSheet
  onClose: () => void
  onSaved: (sheet: MarkSheet, name: string) => void
}

function LateForm({ student, sheet, onClose, onSaved }: LateMarksModalProps & { student: MarkSheetStudent }) {
  const [entry, setEntry] = useState<MarkEntry>(() => entryOf(student))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onSaved(await addLateMarks(sheet.class.classId, sheet.period.periodId, entryInput(student.attemptId, entry)), student.name)
    } catch (err) {
      setError(wordsOf(err, "The marks couldn't be added. Try again."))
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save}>
      <ModalHeader
        title={`Add ${student.name}’s marks`}
        subtitle={`${sheet.class.code}, ${sheet.period.name}. They are locked as soon as you add them${sheet.period.role === 'final' ? ', and the final mark goes on the permanent record' : ''}.`}
        icon={UserPlusIcon}
      />
      <ModalBody>
        <MarkFields student={student} entry={entry} onChange={(patch) => setEntry((was) => ({ ...was, ...patch }))} disabled={busy} />
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{error}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={busy} disabled={markProblem(entry.mark) !== null}>Add and lock</Button>
      </ModalFooter>
    </form>
  )
}

export default function LateMarksModal(props: LateMarksModalProps) {
  return (
    <Modal isOpen={props.student !== null} onClose={props.onClose} size="4xl">
      {props.student && <LateForm key={props.student.attemptId} {...props} student={props.student} />}
    </Modal>
  )
}

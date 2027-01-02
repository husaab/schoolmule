'use client'

// Deleting a response: one child's, or everything a family sent on the form.

import { useState } from 'react'
import { TrashIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { deleteWarning } from '@/lib/acceptForm'
import { andList } from '@/lib/familyForm'
import { failureText } from '@/lib/listImport'
import { deleteSubmission } from '@/services/registrationService'
import type { FormSubmission } from '@/services/types/registration'

interface Props {
  submission: FormSubmission | null
  onClose: () => void
  onDeleted: () => void
}

export default function DeleteResponseModal({ submission, onClose, onDeleted }: Props) {
  return (
    <Modal isOpen={submission !== null} onClose={onClose} size="md" ariaLabel="Delete this response">
      {submission && <Ask key={submission.submissionId} submission={submission} onClose={onClose} onDeleted={onDeleted} />}
    </Modal>
  )
}

function Ask({ submission, onClose, onDeleted }: { submission: FormSubmission; onClose: () => void; onDeleted: () => void }) {
  const others = submission.family?.others ?? []
  const [all, setAll] = useState(false)
  const [going, setGoing] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const remove = async () => {
    setGoing(true)
    setProblem(null)
    try {
      await deleteSubmission(submission.submissionId, all)
      onDeleted()
    } catch (err) {
      // One with a payment is kept; the server says why.
      setProblem(failureText(err, 'This couldn’t be deleted. Please try again.'))
      setGoing(false)
    }
  }

  return (
    <>
      <ModalHeader title="Delete this response?" tone="danger" icon={TrashIcon} />
      <ModalBody>
        {others.length > 0 && (
          <fieldset className="space-y-2.5 text-sm text-slate-800" disabled={going}>
            <legend className="mb-2 text-slate-600">This family sent {others.length + 1} children on one form.</legend>
            {([[false, 'Only this child'], [true, `The whole family, with ${andList(others.map((o) => o.name))}`]] as const).map(([value, label]) => (
              <label key={label} className="flex cursor-pointer items-start gap-2.5">
                <input type="radio" name="delete-who" checked={all === value} onChange={() => setAll(value)} className="mt-0.5 h-4 w-4 cursor-pointer accent-rose-600" />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <p className="text-sm leading-relaxed text-slate-600">
          {deleteWarning({ importedAs: submission.importedStudentId ? submission.importedStudentName || 'The child' : null, family: submission.family, all })}
        </p>
        {problem && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-800">{problem}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" disabled={going} onClick={onClose}>Cancel</Button>
        <Button type="button" variant="danger" loading={going} onClick={() => void remove()}>{all ? `Delete all ${others.length + 1}` : 'Delete'}</Button>
      </ModalFooter>
    </>
  )
}

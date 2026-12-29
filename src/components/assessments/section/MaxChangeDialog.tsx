// File: src/components/assessments/section/MaxChangeDialog.tsx
'use client'
// "Change the maximum to 10?": asked before an assessment's maximum changes
// under marks already given. The words are lib/maxChange.ts's.

import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { maxChangeQuestion, type MaxChange } from '@/lib/maxChange'

export default function MaxChangeDialog({ changes, onKeep, onConfirm }: { changes: MaxChange[] | null; onKeep: () => void; onConfirm: () => void }) {
  if (!changes) return null
  const q = maxChangeQuestion(changes)
  return (
    <Modal isOpen onClose={onKeep} size="md" closeOnEscape ariaLabel={q.title}>
      <ModalHeader title={q.title} subtitle={q.subtitle} tone="warning" icon={ExclamationTriangleIcon} />
      <ModalBody className="!space-y-3">
        {q.lines.map((line) => <p key={line} className="text-[15px] leading-relaxed text-slate-800">{line}</p>)}
        {q.items.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {q.items.map((item) => <li key={item} className="py-2.5 text-sm text-slate-800">{item}</li>)}
          </ul>
        )}
        <p className="text-sm text-slate-500">{q.tip}</p>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onConfirm}>{q.go}</Button>
        <Button type="button" onClick={onKeep} autoFocus>{q.keep}</Button>
      </ModalFooter>
    </Modal>
  )
}

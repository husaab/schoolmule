// src/components/observe/schools/DeleteSchoolModal.tsx
// Observe → Schools → Delete: only an empty school (no accounts, students or
// classes) can go, with its school years, terms and logo. A school with
// anything in it says why instead.
'use client'

import { useState } from 'react'
import { TrashIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader, RecordFacts } from '@/components/shared/modalKit'
import { deleteSchool } from '@/services/observeSchoolsService'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

interface Props {
  school: ObserveSchool | null
  onClose: () => void
  onDeleted: () => void
}

export default function DeleteSchoolModal({ school, onClose, onDeleted }: Props) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [deleting, setDeleting] = useState(false)

  const confirm = async () => {
    if (!school) return
    setDeleting(true)
    try {
      await deleteSchool(school.code)
      showNotification(`${school.name} deleted`, 'success')
      onDeleted()
      onClose()
    } catch (err) {
      showNotification(err instanceof Error && err.message ? err.message : "The school couldn't be deleted", 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Modal isOpen={school !== null} onClose={onClose} closeOnEscape ariaLabel="Delete school" style="w-full max-w-md">
      {school && (
        <>
          <ModalHeader title={`Delete ${school.name}?`} icon={TrashIcon} tone="danger" />
          <ModalBody>
            <RecordFacts facts={[
              { label: 'Code', value: school.code },
              { label: 'School year', value: school.activeYear ?? 'None' },
            ]} />
            {school.canDelete ? (
              <ConfirmBody consequences={{
                title: 'This removes',
                items: ['The school and its place on the signup page', 'Its school years and terms', 'Its uploaded logo'],
              }}>
                The school is empty: no accounts, students or classes. This can&apos;t be undone, but you can create it again later.
              </ConfirmBody>
            ) : (
              <ConfirmBody tone="warning">
                Only an empty school can be deleted. {school.deleteBlockedReason} To take it off the signup page, edit it and untick Show on the signup page.
              </ConfirmBody>
            )}
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose}>{school.canDelete ? 'Cancel' : 'Close'}</Button>
            {school.canDelete && <Button type="button" variant="danger" loading={deleting} onClick={() => void confirm()}>Delete school</Button>}
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}

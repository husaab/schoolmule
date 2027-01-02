'use client'
// Users → an account whose phone is gone: a full administrator takes the
// authenticator app off it. They go back to emailed codes and are told by email.

import { useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { DevicePhoneMobileIcon } from '@heroicons/react/24/outline'
import { codeFailure, removeAppText } from '@/lib/twoStep'
import { removeTwoStepApp } from '@/services/adminUserService'
import type { TwoStepMethod } from '@/services/types/twoStep'
import { useNotificationStore } from '@/store/useNotificationStore'

export default function RemoveApp({ userId, name, onRemoved }: { userId: string; name: string; onRemoved: (method: TwoStepMethod | null) => void }) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const remove = async () => {
    setBusy(true)
    try {
      const { data } = await removeTwoStepApp(userId)
      setOpen(false)
      showNotification(`Removed. ${name} gets codes by email now.`, 'success')
      onRemoved(data.twoStep)
    } catch (err) {
      showNotification(codeFailure(err), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="cursor-pointer text-left text-sm font-medium text-rose-700 hover:underline">
        Lost phone? Remove the app
      </button>
      <Modal isOpen={open} onClose={() => !busy && setOpen(false)} size="sm" ariaLabel="Remove the authenticator app">
        <ModalHeader title="Remove the app?" tone="danger" icon={DevicePhoneMobileIcon} />
        <ModalBody><ConfirmBody>{removeAppText(name)}</ConfirmBody></ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant="danger" onClick={() => void remove()} loading={busy}>Remove the app</Button>
        </ModalFooter>
      </Modal>
    </>
  )
}

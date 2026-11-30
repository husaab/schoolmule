'use client'

// Unsaved changes on a Shop screen that saves with a button: a click on any
// in-app link asks first (lib/leaveGuard decides which clicks count), and
// closing or reloading the tab gets the browser's own question.

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { guardedLinkTarget } from '@/lib/leaveGuard'

export function useLeaveGuard(active: boolean) {
  const router = useRouter()
  const [target, setTarget] = useState<string | null>(null)

  useEffect(() => {
    if (!active) return
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (!(a instanceof HTMLAnchorElement)) return
      const to = guardedLinkTarget(
        {
          href: a.href,
          target: a.getAttribute('target'),
          download: a.hasAttribute('download'),
          button: e.button,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          handled: a.dataset.leaveHandled === 'true',
        },
        window.location,
      )
      if (!to) return
      e.preventDefault()
      e.stopPropagation()
      setTarget(to)
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    // On window, in the capture phase: before Next's own link handling sees the click.
    window.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [active])

  return {
    target,
    stay: () => setTarget(null),
    leave: () => {
      const to = target
      setTarget(null)
      if (to) router.push(to)
    },
  }
}

export function LeaveConfirmModal({
  target,
  onStay,
  onLeave,
  message = 'Your changes aren’t saved yet. If you leave now, they’re lost.',
}: {
  target: string | null
  onStay: () => void
  onLeave: () => void
  message?: string
}) {
  return (
    <Modal isOpen={Boolean(target)} onClose={onStay} size="md" ariaLabel="Leave without saving?">
      <ModalHeader title="Leave without saving?" icon={ExclamationTriangleIcon} tone="warning" />
      <ModalBody>
        <ConfirmBody tone="warning">{message}</ConfirmBody>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onLeave}>
          Leave
        </Button>
        <Button onClick={onStay} autoFocus>
          Keep editing
        </Button>
      </ModalFooter>
    </Modal>
  )
}

'use client'
// Cancelling the plan: what happens and when, before it is confirmed.

import { useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalHeader } from '@/components/shared/modalKit'
import { cancelWords, type BillingFailure } from '@/lib/billingManage'
import type { BillingDetails } from '@/services/types/billing'
import { DialogEnd } from './BillingSection'

interface CancelPlanProps {
  billing: BillingDetails
  busy: boolean
  failure: BillingFailure | null
  onClose: () => void
  onConfirm: () => void
}

export default function CancelPlanModal({ billing, busy, failure, onClose, onConfirm }: CancelPlanProps) {
  // As the server last said it would end: once it is cancelled, or while Stripe is silent, it says nothing.
  const [from, setFrom] = useState(billing)
  if (billing !== from && billing.cancelEnds !== null) setFrom(billing)
  const { text, points } = cancelWords(from, new Date())
  return (
    <Modal isOpen onClose={() => { if (!busy) onClose() }} size="md" closeOnEscape ariaLabel="Cancel your plan">
      <ModalHeader title="Cancel your plan?" icon={ExclamationTriangleIcon} tone="warning" />
      <ModalBody>
        <ConfirmBody tone="warning" consequences={{ title: 'Good to know', items: points }}>{text}</ConfirmBody>
      </ModalBody>
      <DialogEnd failure={failure}>
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Don’t cancel</Button>
        <Button type="button" variant="danger" loading={busy} disabled={from.cancelEnds === null} onClick={onConfirm}>Cancel plan</Button>
      </DialogEnd>
    </Modal>
  )
}

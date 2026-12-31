'use client'
// A payment that didn't go through: what is due, and trying the card on file.

import { Button } from '@/components/shared/modalKit'
import { cardWords, dueWords, type BillingFailure } from '@/lib/billingManage'
import type { BillingDetails } from '@/services/types/billing'
import { Problem } from './BillingSection'

interface PaymentDueProps {
  billing: BillingDetails
  busy: string | null
  failure: BillingFailure | null
  onPay: () => void
  onUpdateCard: () => void
}

export default function PaymentDue({ billing, busy, failure, onPay, onUpdateCard }: PaymentDueProps) {
  const now = new Date()
  const { title, text } = dueWords(billing, now)
  const card = billing.paymentMethod
  // Not a card that has expired, or was just refused.
  const payFirst = card !== null && !cardWords(card, now).expired && failure?.fix !== 'card'
  const pay = card && (
    <Button key="pay" type="button" variant={payFirst ? 'primary' : 'secondary'} loading={busy === 'pay-now'} disabled={busy !== null} onClick={onPay} className="min-h-10">Pay now</Button>
  )
  const update = (
    <Button key="card" type="button" variant={payFirst ? 'secondary' : 'primary'} loading={busy === 'card'} disabled={busy !== null} onClick={onUpdateCard} className="min-h-10">{card ? 'Update card' : 'Add a card'}</Button>
  )
  return (
    <section aria-label="Payment due" className="max-w-3xl space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-700">{text}</p>
      </div>
      {failure && <Problem failure={failure} />}
      <div className="flex flex-wrap gap-2 max-sm:flex-col">{payFirst ? [pay, update] : [update, pay]}</div>
    </section>
  )
}

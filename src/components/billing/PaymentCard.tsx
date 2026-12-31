'use client'
// The card that is charged, and Stripe's form for another one.

import { CreditCardIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { cardWords } from '@/lib/billingManage'
import type { BillingDetails } from '@/services/types/billing'
import StripeForm, { type FormSecret } from './StripeForm'

interface PaymentCardProps {
  billing: BillingDetails
  busy: string | null
  /** Set while Stripe's form is open. */
  form: FormSecret | null
  onUpdate: () => void
  onClose: () => void
  onDone: () => void
}

export default function PaymentCard({ billing, busy, form, onUpdate, onClose, onDone }: PaymentCardProps) {
  const { paymentMethod, stripeAnswered, publishableKey } = billing
  const card = paymentMethod && cardWords(paymentMethod, new Date())
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p className="flex items-center gap-3 text-sm">
          <CreditCardIcon className="h-6 w-6 shrink-0 text-slate-400" aria-hidden="true" />
          {card ? (
            <span>
              <span className="block font-medium text-slate-900">{card.name}</span>
              <span className={card.expired ? 'font-medium text-rose-700' : 'text-slate-500'}>{card.expiry}</span>
            </span>
          ) : (
            <span className="text-slate-600">{stripeAnswered ? 'No card on file.' : 'Your card didn’t load.'}</span>
          )}
        </p>
        {form
          ? <Button type="button" variant="secondary" onClick={onClose} className="min-h-10">Don’t change it</Button>
          : <Button type="button" variant="secondary" loading={busy === 'card'} disabled={busy !== null} onClick={onUpdate} className="min-h-10">{paymentMethod || !stripeAnswered ? 'Update card' : 'Add a card'}</Button>}
      </div>
      {form && <StripeForm key={form.n} what="card" publishableKey={publishableKey} clientSecret={form.secret} onDone={onDone} onAgain={onUpdate} busy={busy === 'card'} />}
    </>
  )
}

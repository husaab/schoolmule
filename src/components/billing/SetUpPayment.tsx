'use client'
// A plan agreed with SchoolMule, before there is a card: what was agreed, when
// the card is charged and how much, and Stripe's form for it. That form takes
// the card and says none of this, so it is all said here first.

import { useEffect, useRef } from 'react'
import { Button } from '@/components/shared/modalKit'
import { setUpWords, taxWords, termsInWords } from '@/lib/agreedPlan'
import type { BillingFailure } from '@/lib/billingManage'
import type { BillingDetails } from '@/services/types/billing'
import { Problem } from './BillingSection'
import StripeForm, { type FormSecret } from './StripeForm'

interface SetUpPaymentProps {
  billing: BillingDetails
  busy: string | null
  /** Set while Stripe's form is open. */
  form: FormSecret | null
  failure: BillingFailure | null
  onOpen: () => void
  onClose: () => void
  onDone: () => void
  onFix: (fix: 'card' | 'details') => void
}

export default function SetUpPayment({ billing, busy, form, failure, onOpen, onClose, onDone, onFix }: SetUpPaymentProps) {
  const { terms, publishableKey, state } = billing
  // What was pressed gives way to the form, and the form to it: the focus goes with them.
  const place = useRef<HTMLDivElement>(null)
  const open = form !== null
  const was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    was.current = open
    const to = open ? place.current : place.current?.querySelector('button')
    to?.focus({ preventScroll: true })
  }, [open])
  return (
    <section aria-label="Set up payment" id="set-up" className="max-w-3xl scroll-mt-24 space-y-5 rounded-2xl border-2 border-accent p-5">
      <div className="space-y-2">
        {terms && <p className="font-medium text-slate-900">{termsInWords(terms, new Date(), taxWords(billing))}</p>}
        <p className="text-sm text-slate-600">{setUpWords(billing, new Date())}</p>
      </div>
      {failure && <Problem failure={failure} onFix={onFix} />}
      <div ref={place} {...(form && { role: 'group', 'aria-label': 'Your card' })} tabIndex={-1} className="space-y-5 focus:outline-none">
        {form ? (
          <>
            <StripeForm key={form.n} what="card" publishableKey={publishableKey} clientSecret={form.secret} onDone={onDone} onAgain={onOpen} busy={busy === 'set-up'} />
            <Button type="button" variant="secondary" onClick={onClose} className="min-h-10 max-sm:w-full">Not now</Button>
          </>
        ) : (
          <Button type="button" loading={busy === 'set-up'} disabled={busy !== null} onClick={onOpen} className="min-h-10 max-sm:w-full">{state === 'payment_failed' || state === 'past_due' ? 'Add a new card' : 'Add a card'}</Button>
        )}
      </div>
    </section>
  )
}

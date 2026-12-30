'use client'
// Stripe's own form in our page: to pay for a plan, or for a new card
// (drawStripeForm.ts). "Try again" always goes back to the server for what the
// form is opened with: the one it had may be too old.

import { useEffect, useRef, useState } from 'react'
import { LockClosedIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import { drawStripeForm } from './drawStripeForm'

/** What a form is opened with. `n` makes each one new, also with the same secret. */
export interface FormSecret {
  secret: string
  n: number
}

interface StripeFormProps {
  what: 'pay' | 'card'
  publishableKey: string | null
  clientSecret: string
  /** The form was filled in and Stripe took it. It is gone by then. */
  onDone: () => void
  /** Opens it anew, with a secret from the server. */
  onAgain: () => void
  busy: boolean
}

const Mail = () => <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium underline underline-offset-2">{CONTACT_EMAIL}</a>

export default function StripeForm({ what, publishableKey, clientSecret, onDone, onAgain, busy }: StripeFormProps) {
  const box = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState<'opening' | 'open' | 'doubted' | 'network' | 'form'>('opening')
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })

  useEffect(() => {
    if (!publishableKey || !box.current) return
    return drawStripeForm({
      publishableKey, clientSecret, box: box.current,
      onOpen: () => setShown('open'),
      onDone: () => done.current(),
      onDoubt: () => setShown('doubted'),
      onBlocked: setShown,
    })
  }, [publishableKey, clientSecret])

  if (!publishableKey) {
    return <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Card payments aren’t set up yet. Email us at <Mail />.</p>
  }
  const again = <Button type="button" variant="secondary" loading={busy} onClick={onAgain}>Try again</Button>
  const form = what === 'pay' ? 'payment form' : 'form for your card'
  if (shown === 'network' || shown === 'form') {
    return (
      <div role="alert" className="space-y-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">
        <p>
          The {form} didn’t open{what === 'pay' && ', and nothing was charged'}.
          {shown === 'network' && ' An ad blocker, or your school’s internet filter, may be blocking stripe.com.'} If it keeps happening, email <Mail />.
        </p>
        {again}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {shown === 'doubted' && (
        <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="min-w-[14rem] flex-1">If you can’t see the {form} below, try again. If it keeps happening, email <Mail />.</p>
          {again}
        </div>
      )}
      <div className="relative">
        {shown === 'opening' && (
          <p role="status" className="absolute inset-x-0 top-0 flex h-40 items-center justify-center gap-3 text-sm text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-accent" aria-hidden="true" />
            Opening the {form}…
          </p>
        )}
        <div ref={box} className="min-h-40" />
      </div>
      <p className="flex items-start gap-1.5 text-sm text-slate-500">
        <LockClosedIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Card details go straight to Stripe, our payment provider. SchoolMule never sees your card number.
      </p>
    </div>
  )
}

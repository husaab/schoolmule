'use client'
// Stripe's own form in our page: to pay for a plan, or for a new card
// (drawStripeForm.ts).

import { useEffect, useRef, useState } from 'react'
import { LockClosedIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import { drawStripeForm } from './drawStripeForm'

interface StripeFormProps {
  publishableKey: string | null
  clientSecret: string
  /** The form was filled in and Stripe took it. It is gone by then. */
  onDone: () => void
}

export default function StripeForm({ publishableKey, clientSecret, onDone }: StripeFormProps) {
  const box = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState<'opening' | 'open' | 'blocked'>('opening')
  const [tries, setTries] = useState(0)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })

  useEffect(() => {
    if (!publishableKey || !box.current) return
    return drawStripeForm({
      publishableKey, clientSecret, box: box.current,
      onOpen: () => setShown('open'),
      onDone: () => done.current(),
      onBlocked: () => setShown('blocked'),
    })
  }, [publishableKey, clientSecret, tries])

  if (shown === 'blocked' || !publishableKey) {
    return (
      <div role="alert" className="space-y-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">
        <p>
          Stripe’s form didn’t load, and nothing was charged. An ad blocker, or your school’s internet filter, may be blocking stripe.com. If it keeps
          happening, email <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium underline underline-offset-2">{CONTACT_EMAIL}</a>.
        </p>
        {publishableKey && <Button type="button" variant="secondary" onClick={() => { setShown('opening'); setTries((n) => n + 1) }}>Try again</Button>}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="relative">
        {shown === 'opening' && (
          <p role="status" className="absolute inset-x-0 top-0 flex h-40 items-center justify-center gap-3 text-sm text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-accent" aria-hidden="true" />
            Opening the payment form…
          </p>
        )}
        <div ref={box} className="min-h-40" />
      </div>
      <p className="flex items-start gap-1.5 text-sm text-slate-500">
        <LockClosedIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Card details go straight to Stripe, our payment provider. SchoolMule never sees them.
      </p>
    </div>
  )
}

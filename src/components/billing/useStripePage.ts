'use client'
// The buttons that go to Stripe, or change something there: busy until the
// browser has left or the answer is here, and a refusal is put in words.
// Someone who opened another page meanwhile is left where they are.

import { useCallback, useEffect, useRef, useState } from 'react'
import { billingFailure, isWebAddress, type BillingFailure, type BillingPress } from '@/lib/billing'
import { ApiError } from '@/services/apiClient'

export function useStripePage<Button extends string>() {
  const [busy, setBusy] = useState<Button | null>(null)
  const [failure, setFailure] = useState<BillingFailure | null>(null)

  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => { here.current = false }
  }, [])

  // The Back button can bring this page back exactly as it was left.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) setBusy(null) }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const run = useCallback(async (button: Button, press: BillingPress, work: () => Promise<'leaving' | void>) => {
    setBusy(button)
    setFailure(null)
    try {
      if ((await work()) !== 'leaving' && here.current) setBusy(null)
    } catch (err) {
      if (!here.current) return
      setFailure(billingFailure(err, press))
      setBusy(null)
    }
  }, [])

  /** Off to one of Stripe's pages: our server gives its address. */
  const go = useCallback((button: Button, press: BillingPress, address: () => Promise<string>) =>
    run(button, press, async () => {
      const url = await address()
      if (!here.current) return
      if (!isWebAddress(url)) throw new ApiError('', { status: 502, code: 'NO_ADDRESS' })
      window.location.assign(url)
      return 'leaving'
    }), [run])

  return { busy, failure, go, run }
}

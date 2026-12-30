'use client'
// Off to one of Stripe's pages: ask our server for its address, then go. The
// button stays busy until the browser has left, and a refusal is put in words.

import { useCallback, useEffect, useState } from 'react'
import { billingFailure, webAddress, type BillingFailure } from '@/lib/billing'

export function useStripePage<Button extends string>() {
  const [busy, setBusy] = useState<Button | null>(null)
  const [failure, setFailure] = useState<BillingFailure | null>(null)

  // The Back button can bring this page back exactly as it was left.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) setBusy(null) }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const go = useCallback(async (button: Button, address: () => Promise<string>) => {
    setBusy(button)
    setFailure(null)
    try {
      window.location.assign(webAddress(await address()))
    } catch (err) {
      setFailure(billingFailure(err))
      setBusy(null)
    }
  }, [])

  return { busy, failure, go }
}

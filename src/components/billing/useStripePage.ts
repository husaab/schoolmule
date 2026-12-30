'use client'
// Off to one of Stripe's pages: ask our server for its address, then go. The
// button stays busy until the browser has left, and a refusal is put in words.
// Someone who opened another page meanwhile is left where they are.

import { useCallback, useEffect, useRef, useState } from 'react'
import { billingFailure, isWebAddress, type BillingFailure } from '@/lib/billing'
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

  const go = useCallback(async (button: Button, address: () => Promise<string>) => {
    setBusy(button)
    setFailure(null)
    try {
      const url = await address()
      if (!here.current) return
      if (!isWebAddress(url)) throw new ApiError('', { status: 502, code: 'NO_ADDRESS' })
      window.location.assign(url)
    } catch (err) {
      if (!here.current) return
      setFailure(billingFailure(err))
      setBusy(null)
    }
  }, [])

  return { busy, failure, go }
}

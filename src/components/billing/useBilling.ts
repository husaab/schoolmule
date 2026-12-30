'use client'
// The school's plan for the billing page: read once, read again when someone
// comes back to the tab, and watched while an answer is on its way (they just
// paid, or a payment failed and they may have changed the card).

import { useCallback, useEffect, useRef, useState } from 'react'
import { BILLING_PATH, hasSubscription, planIsOn, waitForPlan } from '@/lib/billing'
import { getBilling } from '@/services/billingService'
import { refreshSession } from '@/services/sessionSync'
import type { Billing } from '@/services/types/billing'
import { useUserStore } from '@/store/useUserStore'

const WATCH_EVERY_MS = 10_000
const WATCH_FOR_MS = 10 * 60_000

export interface BillingView {
  /** Null until the first answer. */
  billing: Billing | null
  /** The first read failed. */
  failed: boolean
  /** They paid, and Stripe hasn't told us yet. */
  confirming: boolean
  /** They paid, and the plan is on. */
  paid: boolean
  reload: () => void
}

/** `justPaid`: Stripe sent them back here after a payment (?done=1). */
export function useBilling(justPaid: boolean): BillingView {
  const [billing, setBilling] = useState<Billing | null>(null)
  const [failed, setFailed] = useState(false)
  const [came, setCame] = useState(justPaid)
  const mounted = useRef(true)

  const read = useCallback(async (): Promise<Billing> => {
    const answer = await getBilling()
    if (!mounted.current) return answer
    setBilling(answer)
    setFailed(false)
    // The line above the page and the menu go by the session.
    const known = useUserStore.getState().user.schoolBilling?.state ?? null
    if (answer.enabled && answer.state !== 'exempt' && answer.state !== known) void refreshSession()
    return answer
  }, [])

  const reload = useCallback(() => {
    setFailed(false)
    read().catch(() => { if (mounted.current) setFailed(true) })
  }, [read])

  useEffect(() => {
    mounted.current = true
    const left = new AbortController()
    if (justPaid) {
      void waitForPlan(read, { signal: left.signal }).then((answer) => { if (!left.signal.aborted && !answer) setFailed(true) })
    } else {
      reload()
    }
    return () => {
      mounted.current = false
      left.abort()
    }
    // Once: taking ?done=1 off the address must not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const plan = billing?.enabled ? billing : null
  const active = plan !== null && planIsOn(plan)
  const unpaid = plan !== null && !active && hasSubscription(plan)
  const confirming = came && !active && !unpaid
  const paid = came && active

  // "Thanks" stays until they leave; a refresh or a bookmark shouldn't say it again.
  useEffect(() => {
    if (paid) window.history.replaceState(window.history.state, '', BILLING_PATH)
  }, [paid])

  const watching = confirming || unpaid
  useEffect(() => {
    if (!watching) return
    const again = () => { read().catch(() => {}) }
    const every = setInterval(again, WATCH_EVERY_MS)
    const stop = setTimeout(() => clearInterval(every), WATCH_FOR_MS)
    return () => {
      clearInterval(every)
      clearTimeout(stop)
    }
  }, [watching, read])

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') read().catch(() => {}) }
    // Back from Stripe with the Back button: they didn't pay, and the page is as they left it.
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      setCame(false)
      onVisible()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onShow)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onShow)
    }
  }, [read])

  return { billing, failed, confirming, paid, reload }
}

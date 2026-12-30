'use client'
// The school's plan for the billing page: read once, read again when someone
// comes back to the tab, and watched while an answer may be on its way (they
// just paid, or a payment failed and they may have changed the card).

import { useCallback, useEffect, useRef, useState } from 'react'
import { BILLING_PATH, cancelledBeforeStart, hasSubscription, planIsOn, waitForPlan } from '@/lib/billing'
import { askStripeAgain, getBilling } from '@/services/billingService'
import { refreshSession } from '@/services/sessionSync'
import type { Billing } from '@/services/types/billing'
import { useUserStore } from '@/store/useUserStore'

const WATCH_EVERY_MS = 10_000
const WATCH_FOR_MS = 10 * 60_000

/**
 * Back from Stripe's payment page. confirming: asking, for ten seconds.
 * unconfirmed: nothing by then, so they see where the plan stands and can
 * choose one; the page goes on asking. paid: the plan is on.
 */
export type AfterPaying = 'confirming' | 'unconfirmed' | 'paid' | null

export interface BillingView {
  /** Null until the first answer. */
  billing: Billing | null
  /** The first read failed. */
  failed: boolean
  after: AfterPaying
  reload: () => void
  /** Has the server ask Stripe now. Never fails: what is known stays. */
  checkAgain: () => Promise<void>
}

/** `justPaid`: Stripe sent them back here after a payment (?done=1). */
export function useBilling(justPaid: boolean): BillingView {
  const [billing, setBilling] = useState<Billing | null>(null)
  const [failed, setFailed] = useState(false)
  const [phase, setPhase] = useState<AfterPaying>(justPaid ? 'confirming' : null)
  const mounted = useRef(true)
  const answered = useRef(false)

  const read = useCallback(async (ask: () => Promise<Billing> = getBilling): Promise<Billing> => {
    const answer = await ask()
    if (!mounted.current) return answer
    setBilling(answer)
    setFailed(false)
    // The line above the page and the menu go by the session, so the two are
    // brought together on opening, whatever the answer is (a school that was
    // just let off has none), and when the state changes after that.
    const now = answer.enabled && answer.state !== 'exempt' ? answer.state : null
    const known = useUserStore.getState().user.schoolBilling?.state ?? null
    if (!answered.current || now !== known) void refreshSession()
    answered.current = true
    return answer
  }, [])

  const reload = useCallback(() => {
    setFailed(false)
    read().catch(() => { if (mounted.current) setFailed(true) })
  }, [read])

  const checkAgain = useCallback(async () => { await read(askStripeAgain).catch(() => {}) }, [read])

  useEffect(() => {
    mounted.current = true
    const left = new AbortController()
    if (justPaid) {
      // Stripe's own news usually comes first; asking finds a payment whose news was lost.
      void checkAgain()
      void waitForPlan(() => read(), { signal: left.signal }).then((answer) => {
        if (left.signal.aborted) return
        setPhase((p) => (p === 'confirming' ? 'unconfirmed' : p))
        if (!answer) setFailed(true)
      })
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
  const cancelled = plan !== null && cancelledBeforeStart(plan)
  const unpaid = plan !== null && !active && !cancelled && hasSubscription(plan)

  // Set while drawing rather than in an effect, so nothing old is seen in between.
  const waiting = phase === 'confirming' || phase === 'unconfirmed'
  if (waiting && active) setPhase('paid')
  // A plan Stripe couldn't charge, or one that was cancelled: the page says that instead.
  else if (waiting && (unpaid || cancelled)) setPhase(null)
  // The page was opened again from the menu, without ?done=1.
  else if (waiting && !justPaid) setPhase(null)

  // "Thanks" stays until they leave; a refresh or a bookmark shouldn't say it again.
  useEffect(() => {
    if (phase === 'paid') window.history.replaceState(window.history.state, '', BILLING_PATH)
  }, [phase])

  // A plan can be chosen again once Stripe has closed the one cancelled in the trial, which it does when the trial ends.
  const closing = cancelled && plan.state === 'grace'
  const watching = waiting || unpaid || closing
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
      setPhase(null)
      onVisible()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onShow)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onShow)
    }
  }, [read])

  return { billing, failed, after: phase, reload, checkAgain }
}

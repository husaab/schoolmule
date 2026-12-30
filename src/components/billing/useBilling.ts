'use client'
// The school's plan for the billing page: read once, read again when someone
// comes back to the tab, and watched while an answer may be on its way (they
// just paid, or a payment failed).

import { useCallback, useEffect, useRef, useState } from 'react'
import { askUntil, hasSubscription, planIsOn } from '@/lib/billing'
import { answerWasLost, didNotHappen, happened, wasDone, type LookedUp } from '@/lib/billingManage'
import { askStripeAgain, getBilling, saveNewCard } from '@/services/billingService'
import { refreshSession } from '@/services/sessionSync'
import type { Billing, BillingDetails, BillingInterval, PlanKey } from '@/services/types/billing'
import { useUserStore } from '@/store/useUserStore'
import { NotDone } from './usePress'

const WATCH_EVERY_MS = 10_000
const WATCH_FOR_MS = 10 * 60_000

/**
 * Stripe's payment form is done. confirming: asking, for ten seconds.
 * unconfirmed: nothing by then, so they see where the plan stands and can
 * choose one; the page goes on asking. paid: the plan is on. card-saved and
 * card-missed: back here from the bank, for a new card. set-up: the same, for the
 * first card of an agreed plan.
 */
export type AfterPaying = 'confirming' | 'unconfirmed' | 'paid' | 'card-saved' | 'set-up' | 'card-missed' | null

/** Whether Stripe was really asked, and if not, how long until it can be (null: we don't know, or we couldn't ask). */
export type CheckedAgain = { asked: boolean; retryAfterSeconds: number | null }

export interface BillingView {
  /** Null until the first answer. */
  billing: Billing | null
  /** The first read failed. */
  failed: boolean
  after: AfterPaying
  reload: () => void
  /** Has the server ask Stripe now. Never fails: what is known stays. */
  checkAgain: () => Promise<CheckedAgain>
  /** Shows the plan as something done with it leaves it. Fails as `change` does. */
  take: (change: () => Promise<Billing>) => Promise<Billing>
  /** `take`, for a change whose answer matters: if it is lost, the server is asked whether it was done, and that is the answer. Fails with NotDone when it wasn't. */
  takeSurely: (press: LookedUp, change: () => Promise<Billing>, about?: { plan: PlanKey; interval: BillingInterval }) => Promise<{ late: boolean }>
  /** The payment form is done: wait for the plan to be on. */
  confirmPaid: () => void
  /** Something else was pressed: stop saying what came of the last form. */
  settle: () => void
}

/** `cameBack`: a bank made Stripe's form leave the page, and it ended here (?done=1, ?card=1). */
export function useBilling(cameBack: 'paid' | 'card' | null): BillingView {
  const [billing, setBilling] = useState<Billing | null>(null)
  const [failed, setFailed] = useState(false)
  const [phase, setPhase] = useState<AfterPaying>(cameBack === 'paid' ? 'confirming' : null)
  const mounted = useRef(true)
  const answered = useRef(false)
  const watched = useRef<AbortController | null>(null)

  /** How many changes have been made from here. */
  const changes = useRef(0)

  const show = useCallback((answer: Billing) => {
    setBilling(answer)
    setFailed(false)
    // The line above the page and the menu go by the session, so the two are
    // brought together on opening, whatever the answer is (a school that was
    // just let off has none), and when what it says changes after that.
    const known = useUserStore.getState().user.schoolBilling ?? null
    const now = answer.enabled && answer.state !== 'exempt' ? answer : null
    const same = now === null ? known === null
      : known !== null && known.state === now.state && known.lastDay === now.lastDay && Boolean(known.cancelledBeforeStart) === now.cancelledBeforeStart
    if (!answered.current || !same) void refreshSession()
    answered.current = true
  }, [])

  const read = useCallback(async (ask: () => Promise<Billing> = getBilling): Promise<Billing> => {
    const before = changes.current
    const answer = await ask()
    // Asked before a change that has been answered since: it is older than what is shown.
    if (mounted.current && before === changes.current) show(answer)
    return answer
  }, [show])

  const take = useCallback(async (change: () => Promise<Billing>): Promise<Billing> => {
    // Done, and only the page couldn't be read after it: read it.
    const answer = await change().catch((err) => { if (wasDone(err)) return getBilling().catch(() => { throw err }); throw err })
    changes.current++
    if (mounted.current) show(answer)
    return answer
  }, [show])

  const reload = useCallback(() => {
    setFailed(false)
    read().catch(() => { if (mounted.current) setFailed(true) })
  }, [read])

  const checkAgain = useCallback(async (): Promise<CheckedAgain> => {
    let checked: CheckedAgain = { asked: false, retryAfterSeconds: null }
    await read(async () => {
      const { billing: answer, ...rest } = await askStripeAgain()
      checked = rest
      return answer
    }).catch(() => {})
    return checked
  }, [read])

  /** Asks for up to ten seconds until it is so. The first look has the server ask Stripe, whose own news may be late or lost. */
  const lookUntil = useCallback((isSo: (b: BillingDetails) => boolean, signal?: AbortSignal) => {
    let first = true
    const look = async (): Promise<Billing> => {
      if (!first) return read()
      first = false
      return read(async () => (await askStripeAgain()).billing)
    }
    return askUntil(look, isSo, { signal })
  }, [read])

  const confirmPaid = useCallback(() => {
    watched.current?.abort()
    const left = new AbortController()
    watched.current = left
    setPhase('confirming')
    void lookUntil(planIsOn, left.signal).then((answer) => {
      if (left.signal.aborted) return
      setPhase((p) => (p === 'confirming' ? 'unconfirmed' : p))
      if (!answer) setFailed(true)
    })
  }, [lookUntil])

  const takeSurely = useCallback(async (press: LookedUp, change: () => Promise<Billing>, about?: { plan: PlanKey; interval: BillingInterval }): Promise<{ late: boolean }> => {
    try {
      await take(change)
      return { late: false }
    } catch (err) {
      if (!answerWasLost(err)) throw err
      const now = await lookUntil((b) => happened(press, b, about))
      // Nobody answers at all: then we can't tell, and say so.
      if (!now?.enabled) throw err
      if (happened(press, now, about)) return { late: true }
      throw new NotDone(didNotHappen(press, now))
    }
  }, [take, lookUntil])

  useEffect(() => {
    mounted.current = true
    // Said once: a refresh or a bookmark of this address must not say it again. The same address, which may be the one no app claims.
    if (cameBack) window.history.replaceState(window.history.state, '', window.location.pathname)
    const finishCard = (saved: 'card-saved' | 'set-up') => take(saveNewCard).then(() => setPhase(saved), () => { setPhase('card-missed'); reload() })
    if (cameBack === 'paid') {
      // For an agreed plan the form took a card and no more: what starts the plan is saving it.
      void read().catch(() => null).then((now) => {
        if (!mounted.current) return
        if (now?.enabled && now.ownerSet) void finishCard('set-up')
        else confirmPaid()
      })
    } else if (cameBack === 'card') void finishCard('card-saved')
    else reload()
    return () => {
      mounted.current = false
      watched.current?.abort()
    }
    // Once, as the page was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const settle = useCallback(() => setPhase((p) => (p === 'confirming' || p === 'unconfirmed' ? p : null)), [])

  const plan = billing?.enabled ? billing : null
  const active = plan !== null && planIsOn(plan)
  const cancelled = plan !== null && plan.cancelledBeforeStart
  const unpaid = plan !== null && !active && !cancelled && hasSubscription(plan)

  // Set while drawing rather than in an effect, so nothing old is seen in between.
  const waiting = phase === 'confirming' || phase === 'unconfirmed'
  if (waiting && active) setPhase('paid')
  // A plan Stripe couldn't charge, or one that was cancelled: the page says that instead.
  else if (waiting && (unpaid || cancelled)) setPhase(null)

  // Stripe closes a plan that was cancelled in the trial when the trial ends, and the plans can be chosen again.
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
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [read])

  return { billing, failed, after: phase, reload, checkAgain, take, takeSurely, confirmPaid, settle }
}

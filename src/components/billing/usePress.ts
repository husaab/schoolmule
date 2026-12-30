'use client'
// The billing page's buttons: one thing at a time, busy until its answer is
// here, and a refusal put in words next to the button that was pressed.

import { useCallback, useEffect, useRef, useState } from 'react'
import { billingFailure, type BillingFailure, type BillingPress } from '@/lib/billingManage'

export type PressFailure<Button> = BillingFailure & { at: Button }

/** It wasn't done, and we know: thrown in place of an answer that was lost. */
export class NotDone extends Error {
  constructor(readonly failure: BillingFailure) { super(failure.text) }
}

export const failureOf = (err: unknown, press: BillingPress): BillingFailure => (err instanceof NotDone ? err.failure : billingFailure(err, press))

export function usePress<Button extends string>() {
  const [busy, setBusy] = useState<Button | null>(null)
  const [failure, setFailure] = useState<PressFailure<Button> | null>(null)
  // A second press can come before the button is drawn as busy.
  const running = useRef(false)
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => { here.current = false }
  }, [])

  /** Answers whether it worked. */
  const run = useCallback(async (button: Button, press: BillingPress, work: () => Promise<unknown>): Promise<boolean> => {
    if (running.current) return false
    running.current = true
    setBusy(button)
    setFailure(null)
    try {
      await work()
      return here.current
    } catch (err) {
      if (here.current) setFailure({ ...failureOf(err, press), at: button })
      return false
    } finally {
      running.current = false
      if (here.current) setBusy(null)
    }
  }, [])

  const clear = useCallback(() => setFailure(null), [])
  return { busy, failure, run, clear }
}

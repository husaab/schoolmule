'use client'
// The billing page's buttons: one thing at a time, busy until its answer is
// here, and a refusal put in words next to the button that was pressed.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { BillingFailure, BillingPress } from '@/lib/billingManage'
import { failureOf } from './surely'

export type PressFailure<Button> = BillingFailure & { at: Button }

/** `ownerSet`: the school's plan was agreed with SchoolMule, which has words of its own. */
export function usePress<Button extends string>(ownerSet = false) {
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
      if (here.current) setFailure({ ...failureOf(err, press, ownerSet), at: button })
      return false
    } finally {
      running.current = false
      if (here.current) setBusy(null)
    }
  }, [ownerSet])

  const clear = useCallback(() => setFailure(null), [])
  return { busy, failure, run, clear }
}

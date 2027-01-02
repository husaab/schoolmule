'use client'
// Where the keyboard and the screen reader are, on the billing page. Whatever
// was pressed there often goes away: a dialog closes, Stripe's form is done, a
// button is over. (The shared Modal doesn't move or hold the focus itself.)

import { useEffect, useRef } from 'react'

/** What had the focus is gone, so nothing has it. */
export const focusIsLost = (): boolean => !document.activeElement || document.activeElement === document.body

/** In a dialog: its first control has the focus when it opens, and what opened it when it closes. */
export function DialogFocus() {
  const here = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const opener = document.activeElement
    const dialog = here.current?.closest('[role="dialog"]')
    const controls = [...(dialog?.querySelectorAll<HTMLElement>('button, input, select') ?? [])]
    controls.find((c) => c.getAttribute('aria-label') !== 'Close' && !c.matches(':disabled'))?.focus()
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus() }
  }, [])
  return <span ref={here} hidden />
}

/** A heading that takes the focus when it appears in the place of something that had it. */
export function useFocusOnMount<T extends HTMLElement>(take: boolean) {
  const ref = useRef<T>(null)
  // As it was when it appeared.
  const first = useRef(take)
  useEffect(() => { if (first.current) ref.current?.focus() }, [])
  return ref
}

'use client'
// One part of the billing page: its name beside it (above it on a phone), and
// what came of the last thing pressed in it.

import { useEffect, useRef, type ReactNode } from 'react'
import { CheckCircleIcon } from '@heroicons/react/24/outline'
import { Button, ModalFooter } from '@/components/shared/modalKit'
import { DialogFocus, focusIsLost } from './focus'
import type { BillingFailure } from '@/lib/billingManage'

// What the page's bar can cover at the top.
const BAR = 96

/** Brings what was just said into sight: on a phone the button can be a screen away from it. (`nearest` counts what the bar covers as seen.) */
function useInSight<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const box = ref.current?.getBoundingClientRect()
    if (box && (box.top < BAR || box.bottom > window.innerHeight)) ref.current?.scrollIntoView({ block: 'center' })
  }, [])
  return ref
}

/** What was done. The focus comes to it when what was pressed is gone (a form, a dialog, a button that is over). */
export function Said({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const ref = useInSight<HTMLDivElement>()
  useEffect(() => { if (focusIsLost()) ref.current?.focus({ preventScroll: true }) }, [ref])
  return (
    <div ref={ref} tabIndex={-1} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 focus:outline-none">
      <p role="status" className="flex min-w-[14rem] flex-1 items-start gap-2">
        <CheckCircleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
        {children}
      </p>
      {action}
    </div>
  )
}

/** Why a press came to nothing, with the way past it. */
export function Problem({ failure, onFix }: { failure: BillingFailure; onFix?: (fix: 'card' | 'details') => void }) {
  const { text, fix } = failure
  const ref = useInSight<HTMLDivElement>()
  return (
    <div ref={ref} role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">
      <p className="min-w-[14rem] flex-1">{text}</p>
      {fix && onFix && <Button type="button" variant="secondary" onClick={() => onFix(fix)}>{fix === 'card' ? 'Update card' : 'Add the address'}</Button>}
    </div>
  )
}

/** A dialog's buttons, with why the last press came to nothing right above them, however long the dialog is. */
export function DialogEnd({ failure, onFix, children }: { failure: BillingFailure | null; onFix?: (fix: 'card' | 'details') => void; children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 bg-white">
      <DialogFocus />
      {failure && <div className="border-t border-line px-6 py-4"><Problem failure={failure} onFix={onFix} /></div>}
      <ModalFooter>{children}</ModalFooter>
    </div>
  )
}

interface BillingSectionProps {
  /** Also the section's place on the page. */
  id: string
  title: string
  children: ReactNode
}

export default function BillingSection({ id, title, children }: BillingSectionProps) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="grid scroll-mt-24 gap-x-8 gap-y-4 border-t border-line pt-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <h2 id={`${id}-title`} className="font-display text-lg font-semibold text-slate-900">{title}</h2>
      <div className="min-w-0 max-w-2xl space-y-4">{children}</div>
    </section>
  )
}

export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-3 first:pt-0">
    <dt className="text-sm text-slate-500">{label}</dt>
    <dd className="text-right text-sm font-medium text-slate-900">{children}</dd>
  </div>
)

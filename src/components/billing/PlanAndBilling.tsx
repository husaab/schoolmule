'use client'
// Admin Panel → School setup → Plan and billing: where the school's plan
// stands, in a sentence, then the plans to choose from, or the plan it has.
// Paying happens on Stripe's pages; this one only opens them.

import { useEffect, useState } from 'react'
import { CheckCircleIcon, CreditCardIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { headerButton } from '@/components/shell/PageHeader'
import { Button } from '@/components/shared/modalKit'
import EmptyState from '@/components/ui/EmptyState'
import { CANCELLED_ACTIONS, billingPageShows, billingSummary, hasSubscription, type BillingSummary } from '@/lib/billing'
import { openPortal, startCheckout, startOver } from '@/services/billingService'
import type { BillingDetails, BillingInterval, PlanKey } from '@/services/types/billing'
import { useUserStore } from '@/store/useUserStore'
import CurrentPlan from './CurrentPlan'
import PlanPicker from './PlanPicker'
import Unconfirmed from './Unconfirmed'
import { useBilling, type BillingView } from './useBilling'
import { useStripePage } from './useStripePage'

const Spinner = ({ label }: { label: string }) => (
  <span role="status" aria-label={label} className="inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-200 border-t-accent" />
)

const studentsLine = ({ students }: BillingDetails): string =>
  students === 0 ? 'Your school has no students yet.' : `Your school has ${students} ${students === 1 ? 'student' : 'students'}.`

function Summary({ summary, children }: { summary: BillingSummary; children?: React.ReactNode }) {
  return (
    <div className="max-w-[68ch] space-y-1">
      <h2 className="font-display text-xl font-semibold leading-7 text-slate-900">{summary.title}</h2>
      {summary.text && <p className="text-sm text-slate-600">{summary.text}</p>}
      {children}
    </div>
  )
}

/** A plan chosen in the free trial and cancelled before its first charge: keep it after all, or clear it and choose again. */
function CancelledPlan({ busy, onUndo, onStartOver }: { busy: 'manage' | 'start-over' | null; onUndo: () => void; onStartOver: () => void }) {
  const [undo, startAgain] = CANCELLED_ACTIONS
  return (
    <section aria-label="Your cancelled plan" className="space-y-2">
      <div className="flex flex-wrap gap-2 max-sm:flex-col">
        <Button type="button" loading={busy === 'manage'} disabled={busy !== null} onClick={onUndo} className="min-h-10">{undo.label}</Button>
        <Button type="button" variant="secondary" loading={busy === 'start-over'} disabled={busy !== null} onClick={onStartOver} className="min-h-10">{startAgain.label}</Button>
      </div>
      <p className="max-w-[60ch] text-sm text-slate-500">
        Undoing it keeps the plan you chose. Choosing a different one clears it, and nothing is charged for it.
      </p>
    </section>
  )
}

function Ready({ billing, view }: { billing: BillingDetails; view: BillingView }) {
  const { after, reload, checkAgain, take } = view
  const { busy, failure, go, run } = useStripePage<PlanKey | 'manage' | 'start-over'>()
  const [interval, setInterval] = useState<BillingInterval>(billing.interval ?? 'month')
  const subscribed = hasSubscription(billing)
  // It had a plan that ended: the invoices are still there to see.
  const hadPlan = !subscribed && billing.currentPeriodEnd !== null
  const manage = () => void go('manage', 'manage', openPortal)

  // Somebody else at the school just paid, or undid the cancellation: it is there to read now.
  const outOfDate = failure?.stale === true
  useEffect(() => { if (outOfDate) reload() }, [outOfDate, reload])

  return (
    <div className="space-y-8">
      {after === 'unconfirmed' && <Unconfirmed checkAgain={checkAgain} />}
      {after === 'paid' && (
        <p role="status" className="flex items-center gap-2.5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {billing.firstChargeOn ? 'Thanks. Your plan is set.' : 'Thanks. Your plan is active.'}
        </p>
      )}
      <Summary summary={billingSummary(billing, new Date())}>
        {!subscribed && <p className="text-sm text-slate-600">{studentsLine(billing)}</p>}
      </Summary>

      {failure && (
        <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <span className="min-w-0 flex-1">{failure.text}</span>
          {failure.manage && !subscribed && <Button type="button" variant="secondary" loading={busy === 'manage'} onClick={manage}>Manage billing</Button>}
        </div>
      )}

      {billing.cancelledBeforeStart
        ? <CancelledPlan busy={busy === 'manage' || busy === 'start-over' ? busy : null} onUndo={manage} onStartOver={() => void run('start-over', 'start-over', () => take(startOver))} />
        : subscribed ? <CurrentPlan billing={billing} busy={busy === 'manage'} onManage={manage} />
        : (
          <PlanPicker
            billing={billing}
            interval={interval}
            onInterval={setInterval}
            busy={busy === 'manage' || busy === 'start-over' ? null : busy}
            disabled={busy !== null}
            onChoose={(plan) => void go(plan, 'pay', () => startCheckout({ plan, interval }))}
          />
        )}
      {hadPlan && !failure?.manage && (
        <p className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
          Looking for an old invoice?
          <Button type="button" variant="secondary" loading={busy === 'manage'} disabled={busy !== null} onClick={manage}>Manage billing</Button>
        </p>
      )}
    </div>
  )
}

/** `justPaid`: back from Stripe after a payment. */
export default function PlanAndBilling({ justPaid }: { justPaid: boolean }) {
  const user = useUserStore((s) => s.user)
  const view = useBilling(justPaid)
  const { billing, failed, after, reload } = view

  if (billing && !billingPageShows(user, billing)) {
    return <EmptyState icon={CreditCardIcon} title="There is no plan to manage here" description="Plans aren’t switched on for your school." />
  }
  if (after === 'confirming' && !failed) {
    return (
      <div role="status" className="flex max-w-[68ch] items-start gap-3">
        <span className="pt-1"><Spinner label="Waiting for the payment" /></span>
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold leading-7 text-slate-900">Your payment is being confirmed. This page will update.</h2>
          <p className="text-sm text-slate-600">It usually takes a few seconds.</p>
        </div>
      </div>
    )
  }
  if (billing?.enabled) return <Ready billing={billing} view={view} />
  if (failed) {
    return (
      <EmptyState
        icon={ExclamationTriangleIcon}
        title="Your plan didn’t load"
        description={justPaid ? 'If you have just paid, your payment is safe. Try again in a moment.' : undefined}
        action={<button type="button" onClick={reload} className={headerButton}>Try again</button>}
      />
    )
  }
  return <div className="flex justify-center py-16"><Spinner label="Loading" /></div>
}

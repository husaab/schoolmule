'use client'
// Admin Panel → School setup → Plan and billing: where the school's plan
// stands, in a sentence, then the plans to choose from, or the plan it has.
// Paying happens on Stripe's pages; this one only opens them.

import { useEffect, useState } from 'react'
import { CheckCircleIcon, CreditCardIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { headerButton } from '@/components/shell/PageHeader'
import { Button } from '@/components/shared/modalKit'
import EmptyState from '@/components/ui/EmptyState'
import { billingPageShows, billingSummary, hasSubscription, type BillingSummary } from '@/lib/billing'
import { openPortal, startCheckout } from '@/services/billingService'
import type { BillingDetails, BillingInterval, PlanKey } from '@/services/types/billing'
import { useUserStore } from '@/store/useUserStore'
import CurrentPlan from './CurrentPlan'
import PlanPicker from './PlanPicker'
import { useBilling, type AfterPaying } from './useBilling'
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

/** Ten seconds went by without word of a payment. */
function Unconfirmed({ checkAgain }: { checkAgain: () => Promise<void> }) {
  const [asked, setAsked] = useState<'no' | 'asking' | 'nothing'>('no')
  const check = async () => {
    setAsked('asking')
    await checkAgain()
    setAsked('nothing')
  }
  return (
    <div role="status" className="max-w-[68ch] rounded-xl bg-fill px-4 py-3 text-sm text-slate-900">
      We haven’t had confirmation of a payment. If you paid, this page will update in a minute. Otherwise choose a plan below.{' '}
      <button
        type="button"
        onClick={() => void check()}
        disabled={asked === 'asking'}
        className="cursor-pointer rounded font-medium text-accent-strong underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:no-underline"
      >
        {asked === 'asking' ? 'Checking…' : 'Check again'}
      </button>
      {asked === 'nothing' && <span className="ml-2 text-slate-600">Nothing yet.</span>}
    </div>
  )
}

function Ready({ billing, after, reload, checkAgain }: { billing: BillingDetails; after: AfterPaying; reload: () => void; checkAgain: () => Promise<void> }) {
  const { busy, failure, go } = useStripePage<PlanKey | 'manage'>()
  const [interval, setInterval] = useState<BillingInterval>(billing.interval ?? 'month')
  const subscribed = hasSubscription(billing)
  // It had a plan that ended: the invoices are still there to see.
  const hadPlan = !subscribed && billing.currentPeriodEnd !== null
  const manage = () => void go('manage', openPortal)

  // "Already has a plan": somebody just paid for it, and it is there to read now.
  const outOfDate = failure?.manage === true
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

      {subscribed
        ? <CurrentPlan billing={billing} busy={busy === 'manage'} onManage={manage} />
        : (
          <PlanPicker
            billing={billing}
            interval={interval}
            onInterval={setInterval}
            busy={busy === 'manage' ? null : busy}
            disabled={busy !== null}
            onChoose={(plan) => void go(plan, () => startCheckout({ plan, interval }))}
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
  const { billing, failed, after, reload, checkAgain } = useBilling(justPaid)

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
  if (billing?.enabled) return <Ready billing={billing} after={after} reload={reload} checkAgain={checkAgain} />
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

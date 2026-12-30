'use client'
// A school with a plan: what it is, what Stripe charges for it, when it renews,
// and the button to Stripe's page where the card, the invoices, the plan and
// cancelling are. A school that has outgrown its plan is asked to move up.
// The price is only ever the one that is charged: our list, or a price set for
// the school since, is for a new subscription and may not be what it pays.

import type { ReactNode } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { PLAN_NAMES, billingDay, cancelledBeforeStart, chargedPrice, planRange } from '@/lib/billing'
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import type { BillingDetails } from '@/services/types/billing'

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-3">
    <dt className="text-sm text-slate-500">{label}</dt>
    <dd className="text-right text-sm font-medium text-slate-900">{children}</dd>
  </div>
)

/** "50 to 150 students", for the plan the school has; null for a price of its own, which has no range. */
const rangeOf = ({ plan, plans }: BillingDetails): string | null => {
  const listed = plan === 'custom' ? undefined : plans.find((p) => p.key === plan)
  return listed ? planRange(listed).toLowerCase() : null
}

/** Nothing is blocked for it: only a question. Stripe shows the new price, with any code the school has. */
function MoveUp({ billing }: { billing: BillingDetails }) {
  const { students, plan, plans, recommendedPlan, customMonthlyCents } = billing
  const next = plans.find((p) => p.key === recommendedPlan && p.key !== 'custom')
  const range = rangeOf(billing)
  const ask = next
    ? `Please move up to the ${next.name} plan in Manage billing. Stripe shows the new price before you confirm.`
    : customMonthlyCents !== null
      ? `We have set a price for your school. Email ${CONTACT_EMAIL} and we will move you to it.`
      : `Please email ${CONTACT_EMAIL} and we will agree on a price.`
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
      <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">Your school has {students} students{plan && range ? `, and the ${PLAN_NAMES[plan]} plan is for ${range}` : ''}.</p>
        <p>{ask} Everything keeps working meanwhile.</p>
      </div>
    </div>
  )
}

interface CurrentPlanProps {
  billing: BillingDetails
  busy: boolean
  onManage: () => void
}

/** Stripe's page: the one way to change any of it. */
function Manage({ children, busy, onManage, note }: { children: string; busy: boolean; onManage: () => void; note: string }) {
  return (
    <div className="space-y-2">
      <Button type="button" loading={busy} onClick={onManage} className="min-h-10">{children}</Button>
      <p className="max-w-[60ch] text-sm text-slate-500">{note} It opens on Stripe, which takes our payments.</p>
    </div>
  )
}

export default function CurrentPlan({ billing, busy, onManage }: CurrentPlanProps) {
  const { plan, interval, currentPeriodEnd, cancelAtPeriodEnd, state, overPlan, students, charged, firstChargeOn } = billing
  // Nothing of it will be charged, so there is nothing of it to list.
  if (cancelledBeforeStart(billing)) return <Manage busy={busy} onManage={onManage} note="See the plan you cancelled.">Manage billing</Manage>

  const failed = state === 'past_due' || state === 'read_only'
  const price = chargedPrice(charged)
  const range = rangeOf(billing)
  return (
    <section aria-label="Your plan" className="space-y-6">
      {overPlan && <MoveUp billing={billing} />}
      <dl className="max-w-xl border-t border-line">
        {plan && <Row label="Plan">{plan === 'custom' ? 'Your school’s own price' : [PLAN_NAMES[plan], range].filter(Boolean).join(', ')}</Row>}
        {price && (
          <Row label="Price">
            {price}, plus applicable taxes
            {charged?.discountNote && <span className="block font-normal text-slate-500">Less your discount: {charged.discountNote}</span>}
          </Row>
        )}
        {interval && <Row label="Paid">{interval === 'year' ? 'Once a year, by card' : 'Every month, by card'}</Row>}
        {state === 'active' && currentPeriodEnd && <Row label={firstChargeOn ? 'First charge' : cancelAtPeriodEnd ? 'Ends' : 'Renews'}>{billingDay(new Date(currentPeriodEnd), new Date())}</Row>}
        <Row label="Students">{students}</Row>
      </dl>
      <Manage busy={busy} onManage={onManage} note="Change your card, see your invoices, switch plans or cancel.">
        {failed ? 'Update your card' : 'Manage billing'}
      </Manage>
    </section>
  )
}

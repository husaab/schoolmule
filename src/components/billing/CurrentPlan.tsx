'use client'
// A school with a plan: what it is, what it costs, when it renews, and the
// button to Stripe's page where the card, the invoices, the plan and
// cancelling are. A school that has outgrown its plan is asked to move up.

import type { ReactNode } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { PLAN_NAMES, billingDay, customAnnualCents, planPrice, planRange } from '@/lib/billing'
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import type { BillingDetails } from '@/services/types/billing'

const priceOf = (billing: BillingDetails) => {
  const { plan, interval, plans, customMonthlyCents: own } = billing
  if (plan === 'custom') return own === null ? null : planPrice({ monthlyCents: own, annualCents: customAnnualCents(own) }, interval ?? 'month')
  const listed = plans.find((p) => p.key === plan)
  return listed ? planPrice(listed, interval ?? 'month') : null
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-3">
    <dt className="text-sm text-slate-500">{label}</dt>
    <dd className="text-sm font-medium text-slate-900">{children}</dd>
  </div>
)

/** Nothing is blocked for it: only a question. */
function MoveUp({ billing }: { billing: BillingDetails }) {
  const { students, plan, plans, recommendedPlan, interval, customMonthlyCents } = billing
  const next = plans.find((p) => p.key === recommendedPlan && p.key !== 'custom')
  const covers = plan && plan !== 'custom' ? `, and the ${PLAN_NAMES[plan]} plan is for ${planRange({ key: plan }).toLowerCase()}` : ''
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
      <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">Your school has {students} students{covers}.</p>
        <p>
          {next
            ? `Please move up to the ${next.name} plan, ${planPrice(next, interval ?? 'month')}, in Manage billing. `
            : customMonthlyCents !== null
              ? `We have set a price for your school. Email ${CONTACT_EMAIL} and we will move you to it. `
              : `Please email ${CONTACT_EMAIL} and we will agree a price. `}
          Everything keeps working meanwhile.
        </p>
      </div>
    </div>
  )
}

interface CurrentPlanProps {
  billing: BillingDetails
  busy: boolean
  onManage: () => void
}

export default function CurrentPlan({ billing, busy, onManage }: CurrentPlanProps) {
  const { plan, interval, currentPeriodEnd, cancelAtPeriodEnd, state, overPlan, students } = billing
  const price = priceOf(billing)
  return (
    <section aria-label="Your plan" className="space-y-6">
      {overPlan && <MoveUp billing={billing} />}
      <dl className="max-w-xl border-t border-line">
        {plan && <Row label="Plan">{plan === 'custom' ? 'Your school’s own price' : `${PLAN_NAMES[plan]}, ${planRange({ key: plan }).toLowerCase()}`}</Row>}
        {price && <Row label="Price">{price}, plus applicable taxes</Row>}
        {interval && <Row label="Paid">{interval === 'year' ? 'Once a year, by card' : 'Every month, by card'}</Row>}
        {state === 'active' && currentPeriodEnd && <Row label={cancelAtPeriodEnd ? 'Ends' : 'Renews'}>{billingDay(new Date(currentPeriodEnd), new Date())}</Row>}
        <Row label="Students">{students}</Row>
      </dl>
      <div className="space-y-2">
        <Button type="button" loading={busy} onClick={onManage} className="min-h-10">{state === 'active' ? 'Manage billing' : 'Update your card'}</Button>
        <p className="max-w-[60ch] text-sm text-slate-500">
          Change your card, see your invoices, switch plans or cancel. It opens on Stripe, which takes our payments.
        </p>
      </div>
    </section>
  )
}

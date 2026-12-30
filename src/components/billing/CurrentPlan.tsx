'use client'
// The plan a school has: what it is, what Stripe charges for it, when it
// renews, and changing, cancelling or keeping it. A school that has outgrown its
// plan is asked to move up. The price is only ever the one that is charged: our
// list, or a price set for the school since, may not be what it pays.

import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { PLAN_NAMES, chargedPrice, dayOf, dayText, planRange } from '@/lib/billing'
import { formatAmount } from '@/lib/billingManage'
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import type { BillingDetails } from '@/services/types/billing'
import { Row } from './BillingSection'

/** "50 to 150 students", for the plan the school has; null for a price of its own, which has no range. */
const rangeOf = ({ plan, plans }: BillingDetails): string | null => {
  const listed = plan === 'custom' ? undefined : plans.find((p) => p.key === plan)
  return listed ? planRange(listed).toLowerCase() : null
}

/** Nothing is blocked for it: only a question, where there is a button for it. */
function MoveUp({ billing }: { billing: BillingDetails }) {
  const { students, plan, plans, recommendedPlan, customMonthlyCents } = billing
  const next = plans.find((p) => p.key === recommendedPlan && p.key !== 'custom')
  const range = rangeOf(billing)
  const ask = next || customMonthlyCents !== null
    ? `Please move ${next ? `up to the ${next.name} plan` : 'to the price we agreed on with your school'}: press Change plan. You see what it costs before you confirm.`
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

/** The one date to know: the first charge, a cancelled plan's last day, or the renewal. */
const nextDay = ({ firstChargeOn, ending, lastDay, currentPeriodEnd }: BillingDetails): [string, string | null] =>
  firstChargeOn ? ['First charge', dayOf(firstChargeOn)] : ending ? ['Ends', lastDay] : ['Renews', dayOf(currentPeriodEnd)]

export type PlanButton = 'change' | 'cancel' | 'keep' | 'start-over'

interface CurrentPlanProps {
  billing: BillingDetails
  /** The button that is working. */
  busy: string | null
  onPress: (button: PlanButton) => void
}

export default function CurrentPlan({ billing, busy, onPress }: CurrentPlanProps) {
  const { plan, interval, state, overPlan, students, charged, creditCents, cancelledBeforeStart, can } = billing
  const [what, day] = nextDay(billing)
  const price = chargedPrice(charged)
  const range = rangeOf(billing)
  const button = (name: PlanButton, label: string, variant: 'primary' | 'secondary') => (
    <Button type="button" variant={variant} loading={busy === name} disabled={busy !== null} onClick={() => onPress(name)} className="min-h-10">{label}</Button>
  )
  return (
    <>
      {overPlan && can.changePlan && <MoveUp billing={billing} />}
      <dl>
        {plan && <Row label="Plan">{[PLAN_NAMES[plan], range].filter(Boolean).join(', ')}</Row>}
        {price && (
          <Row label="Price">
            {price}, plus applicable taxes
            {charged?.discountNote && <span className="block font-normal text-slate-500">Less your discount: {charged.discountNote}</span>}
          </Row>
        )}
        {interval && <Row label="Paid">{interval === 'year' ? 'Once a year, by card' : 'Every month, by card'}</Row>}
        {state === 'active' && day && <Row label={what}>{dayText(day, new Date())}</Row>}
        {creditCents > 0 && <Row label="Credit">{formatAmount(creditCents)}, comes off your next charges</Row>}
        <Row label="Students">{students}</Row>
      </dl>
      <div className="flex flex-wrap gap-2 max-sm:flex-col">
        {can.resume && button('keep', 'Keep my plan', 'primary')}
        {cancelledBeforeStart && button('start-over', 'Choose a different plan', 'secondary')}
        {can.changePlan && button('change', 'Change plan', overPlan ? 'primary' : 'secondary')}
        {can.cancel && button('cancel', 'Cancel plan', 'secondary')}
      </div>
    </>
  )
}

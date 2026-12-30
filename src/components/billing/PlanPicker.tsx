'use client'
// Choosing a plan: monthly or annual, the three plans with the one that fits
// marked, and a school's own price once there is one (or who to ask for it).

import { Button } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import { BIGGER, annualSaving, customAnnualCents, formatPrice, planPrice, planRange, priceIn, showsOwnPrice } from '@/lib/billing'
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import type { BillingDetails, BillingInterval, BillingPlan, PlanKey } from '@/services/types/billing'

const INTERVALS = [{ id: 'month', label: 'Monthly' }, { id: 'year', label: 'Annual' }] as const

interface PlanPickerProps {
  billing: BillingDetails
  interval: BillingInterval
  onInterval: (interval: BillingInterval) => void
  /** What is working: the plan whose form is opening, or anything else on the page. */
  busy: string | null
  onChoose: (plan: PlanKey) => void
}

type Priced = Pick<BillingPlan, 'monthlyCents' | 'annualCents'>

/** "$179 a month", and under it what the other way of paying costs. */
function Price({ plan, interval }: { plan: Priced; interval: BillingInterval }) {
  const cents = priceIn(plan, interval)
  if (cents === null) return null
  return (
    <div>
      <p className="flex items-baseline gap-1.5">
        <span className="font-display text-3xl font-semibold tabular-nums text-slate-900">{formatPrice(cents)}</span>
        <span className="text-sm text-slate-500">a {interval}</span>
      </p>
      <p className="mt-1 text-sm text-slate-500">
        {interval === 'year' ? `Saves ${formatPrice(annualSaving(plan))} over paying monthly` : `Or ${planPrice(plan, 'year')}`}
      </p>
    </div>
  )
}

/** "Over 300 students", from the server's numbers. */
const biggerRange = ({ plans }: BillingDetails): string => planRange(plans.find((p) => p.key === 'custom') ?? BIGGER)

function OwnPrice({ billing, interval, busy, onChoose }: Omit<PlanPickerProps, 'onInterval'>) {
  const monthly = billing.customMonthlyCents
  if (monthly === null) {
    return (
      <div className="rounded-2xl bg-side p-5">
        <h3 className="font-display text-lg font-semibold text-slate-900">{biggerRange(billing)}? Talk to us</h3>
        <p className="mt-1 max-w-[60ch] text-sm text-slate-600">
          We agree on a price with bigger schools. Email{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-accent-strong underline underline-offset-2">{CONTACT_EMAIL}</a>{' '}
          and you can pay for it here once it is set.
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border-2 border-accent p-5">
      <div className="space-y-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900">Custom plan</h3>
          <p className="text-sm text-slate-500">The price we agreed on with your school</p>
        </div>
        <Price plan={{ monthlyCents: monthly, annualCents: customAnnualCents(monthly) }} interval={interval} />
      </div>
      <Button type="button" loading={busy === 'custom'} disabled={busy !== null} onClick={() => onChoose('custom')} className="min-h-10 max-sm:w-full">Choose this plan</Button>
    </div>
  )
}

export default function PlanPicker(props: PlanPickerProps) {
  const { billing, interval, onInterval, busy, onChoose } = props
  const { students } = billing
  const own = showsOwnPrice(billing)
  // Nobody is on the list yet, so nothing says which plan fits.
  const fits = own || students === 0 ? null : billing.recommendedPlan
  const plans = billing.plans.filter((p) => p.key !== 'custom')

  return (
    <section aria-labelledby="choose-a-plan">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div>
          <h2 id="choose-a-plan" className="font-display text-lg font-semibold text-slate-900">Choose a plan</h2>
          <p className="text-sm text-slate-500">Every plan has every feature. Pay for a year and two months are free.</p>
        </div>
        <Segmented label="How often to pay" options={INTERVALS} value={interval} onChange={onInterval} disabled={busy !== null} />
      </div>

      <div className="mt-5 space-y-4">
        {own && <OwnPrice {...props} />}
        <ul className="grid gap-4 md:grid-cols-3">
          {plans.map((plan) => {
            const isFit = plan.key === fits
            const tooSmall = plan.maxStudents !== null && students > plan.maxStudents
            return (
              <li key={plan.key} className={`flex flex-col gap-4 rounded-2xl p-5 ${isFit ? 'border-2 border-accent' : 'border border-line m-px'}`}>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <h3 className="font-display text-lg font-semibold text-slate-900">{plan.name}</h3>
                    {isFit && <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-strong">Recommended</span>}
                  </div>
                  <p className="text-sm text-slate-500">{planRange(plan)}</p>
                </div>
                <Price plan={plan} interval={interval} />
                {tooSmall && <p className="text-sm text-slate-500">Your school has more students than this.</p>}
                <Button
                  type="button"
                  variant={isFit ? 'primary' : 'secondary'}
                  loading={busy === plan.key}
                  disabled={busy !== null}
                  onClick={() => onChoose(plan.key)}
                  aria-label={`Choose the ${plan.name} plan, ${planPrice(plan, interval)}`}
                  className="mt-auto min-h-10 w-full"
                >
                  Choose this plan
                </Button>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="mt-4 space-y-1 text-sm text-slate-500">
        <p>{billing.taxNote ?? 'Prices are in Canadian dollars, plus applicable taxes.'} You pay by card, here in SchoolMule. Card details go straight to Stripe, our payment provider.</p>
        {!own && (
          <p>
            {biggerRange(billing)}? Email <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-accent-strong underline underline-offset-2">{CONTACT_EMAIL}</a> and we will agree on a price.
          </p>
        )}
      </div>
    </section>
  )
}

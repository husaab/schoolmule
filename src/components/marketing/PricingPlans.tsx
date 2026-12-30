import { BIGGER, PLANS, formatPrice, planRange } from '@/lib/billing'
import { FREE_LINE } from '@/lib/marketing/pricing'
import DemoLink from './DemoLink'
import StartLink from './StartLink'
import { TextLink } from './ui'

/**
 * The three plans side by side, then the schools over 300, then the way to
 * start. Both prices are on every card, so there is nothing to switch.
 */
export default function PricingPlans({ from, headingLevel: Heading = 'h3' }: { from: string; headingLevel?: 'h2' | 'h3' }) {
  return (
    <div className="grid gap-5">
      <ul className="grid gap-5 md:grid-cols-3">
        {PLANS.map((plan) => (
          <li key={plan.key} className="grid content-start gap-6 rounded-[1.25rem] bg-white p-7 ring-1 ring-hairline">
            <div className="grid gap-1">
              <Heading className="text-xl font-semibold text-ink">{plan.name}</Heading>
              <p className="text-slate-600">{planRange(plan)}</p>
            </div>
            <div className="grid gap-1">
              <p className="flex items-baseline gap-2">
                <span className="text-[2.75rem] font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">{formatPrice(plan.monthlyCents)}</span>{' '}
                <span className="text-slate-600">a month</span>
              </p>
              <p className="text-slate-600">or {formatPrice(plan.annualCents)} a year</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-[1.25rem] bg-white px-7 py-6 ring-1 ring-hairline">
        <div className="grid gap-1">
          <Heading className="text-xl font-semibold text-ink">{planRange(BIGGER)}</Heading>
          <p className="text-slate-600">We agree on a price with you, with the same features.</p>
        </div>
        <TextLink href="/contact" className="min-h-11">Talk to us</TextLink>
      </div>
      <p className="text-[0.95rem] text-slate-600">
        Every plan has every feature. A year costs ten months, so two are free. Prices are in Canadian dollars, plus applicable taxes.
      </p>
      <div className="mt-3 flex w-full flex-wrap items-center gap-3 max-sm:[&>a]:w-full">
        <StartLink from={`${from}-pricing`}>Start your school free</StartLink>
        <DemoLink from={`${from}-pricing`} variant="secondary" />
        <p className="text-[0.95rem] text-slate-600 sm:ml-2">{FREE_LINE}</p>
      </div>
    </div>
  )
}

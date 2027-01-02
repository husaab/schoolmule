// The website's words about price, written from the plans themselves
// (lib/billing) so a price is never typed twice. The cards are in
// components/marketing/PricingPlans.

import { BIGGER, PLANS, formatPrice, planRange, startingPrice } from '@/lib/billing'
import { softwareSchema } from './seo'

/** The page that has all of it. */
export const PRICING_PATH = '/pricing'

export const FREE_LINE = 'Free for 30 days. No card needed.'

/** "Free for 30 days, then from $79 a month" */
export const FREE_THEN_LINE = `Free for 30 days, then from ${startingPrice()} a month`

const [small, medium, large] = PLANS.map((p) => ({ price: `${formatPrice(p.monthlyCents)} a month`, range: planRange(p).toLowerCase() }))

/** "What does SchoolMule cost?", on the homepage and the Islamic schools page. */
export const PRICE_ANSWER =
  `SchoolMule is free for 30 days, with no card. After that it is ${small.price} for a school with ${small.range}, ${medium.price} for ${medium.range} and ${large.price} for ${large.range}, plus applicable taxes. ` +
  `Every plan has every feature, and paying by the year gives you two months free. ${planRange(BIGGER)}, talk to us.`

export const PRICING_DESCRIPTION =
  `SchoolMule is free for 30 days, with no card. Then ${PLANS.slice(0, -1).map((p) => formatPrice(p.monthlyCents)).join(', ')} or ${formatPrice(PLANS[PLANS.length - 1].monthlyCents)} a month by the size of your school, with every feature in every plan.`

/** "$790, $1,790 or $2,750" */
export const ANNUAL_PRICES = `${PLANS.slice(0, -1).map((p) => formatPrice(p.annualCents)).join(', ')} or ${formatPrice(PLANS[PLANS.length - 1].annualCents)}`

const dollars = (cents: number) => String(cents / 100)

/** For the pages that show the prices. */
export const pricedSoftwareSchema = {
  ...softwareSchema,
  offers: {
    '@type': 'AggregateOffer',
    priceCurrency: 'CAD',
    lowPrice: dollars(Math.min(...PLANS.map((p) => p.monthlyCents))),
    highPrice: dollars(Math.max(...PLANS.map((p) => p.monthlyCents))),
    offerCount: PLANS.length,
  },
}

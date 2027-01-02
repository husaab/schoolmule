// The website's words about price, written from the plans themselves
// (lib/billing) so a price is never typed twice. The homepage's cards are in
// components/marketing/PricingPlans, the pricing page's in PricePicker.

import { BIGGER, PLANS, annualSaving, formatPrice, planRange, startingPrice } from '@/lib/billing'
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

/** What Google shows under the pricing page's title. */
export const PRICING_DESCRIPTION =
  `School software priced in Canadian dollars: ${PLANS.slice(0, -1).map((p) => formatPrice(p.monthlyCents)).join(', ')} or ${formatPrice(PLANS[PLANS.length - 1].monthlyCents)} a month by the size of your school. Every feature in every plan, free for 30 days, with no card.`

/** "$790, $1,790 or $2,750" */
export const ANNUAL_PRICES = `${PLANS.slice(0, -1).map((p) => formatPrice(p.annualCents)).join(', ')} or ${formatPrice(PLANS[PLANS.length - 1].annualCents)}`

/** A size of school to pick on the pricing page, in words; a school over 300 has no price of ours. */
export interface PriceChoice {
  key: string
  name: string
  /** "Under 50", "50 to 150": the page says "students" after it. */
  size: string
  prices: { month: string; year: string; saving: string } | null
}

const sizeOf = (p: Parameters<typeof planRange>[0]): string => planRange(p).replace(/ students$/, '')

export const PRICE_CHOICES: PriceChoice[] = [
  ...PLANS.map((p) => ({
    key: p.key,
    name: p.name,
    size: sizeOf(p),
    prices: { month: formatPrice(p.monthlyCents), year: formatPrice(p.annualCents), saving: formatPrice(annualSaving(p)) },
  })),
  { key: 'bigger', name: planRange(BIGGER), size: sizeOf(BIGGER), prices: null },
]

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

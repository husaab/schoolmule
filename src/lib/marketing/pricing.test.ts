// The website's prices, everywhere they are written, and that /pricing is a website page like the others.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import sitemap from '@/app/sitemap'
import PricePicker from '@/components/marketing/PricePicker'
import PricingPlans from '@/components/marketing/PricingPlans'
import { SIGNUP_COPY } from '@/components/signup/signupCopy'
import { WEBSITE_PATHS, isPublicFormPath, isPublicShopPath, resolveRedirect } from '@/lib/authRouting'
import { PLANS, formatPrice } from '@/lib/billing'
import { isWebsiteSection } from '@/lib/publicRoutes'
import { PRICE_ANSWER, PRICE_CHOICES, PRICING_DESCRIPTION, pricedSoftwareSchema } from './pricing'
import { MARKETING_PAGES } from './site'

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

describe('the prices on the website', () => {
  it('the answer principals read first', () => {
    expect(PRICE_ANSWER).toBe(
      'SchoolMule is free for 30 days, with no card. After that it is $79 a month for a school with under 50 students, $179 a month for 50 to 150 students and $275 a month for 151 to 300 students, plus applicable taxes. Every plan has every feature, and paying by the year gives you two months free. Over 300 students, talk to us.',
    )
  })

  it('the cards show every plan by the month and by the year, and who to ask over 300', () => {
    const cards = text(renderToStaticMarkup(createElement(PricingPlans, { from: 'test' })))
    for (const said of [
      'Small Under 50 students $79 a month or $790 a year',
      'Medium 50 to 150 students $179 a month or $1,790 a year',
      'Large 151 to 300 students $275 a month or $2,750 a year',
      'Over 300 students We agree on a price with you, with the same features. Talk to us',
      'plus applicable taxes',
      'Free for 30 days. No card needed.',
    ]) expect(cards).toContain(said)
  })

  it('the pricing page names every price at once, and no day: it was made before today', () => {
    const shown = (startWith: string) => text(renderToStaticMarkup(createElement(PricePicker, { choices: PRICE_CHOICES, startWith, from: 'test' })))
    const medium = shown('medium')
    for (const said of [
      'How many students do you have?',
      'Under 50 students $79 a month', '50 to 150 students $179 a month', '151 to 300 students $275 a month', 'Over 300 students Talk to us',
      'Medium $179 a month For the whole school. Or $1,790 a year, which saves you $358.',
      'Start your school free', '$0 today. Free for 30 days, with no card.',
      'Canadian dollars, plus applicable taxes.',
    ]) expect(medium).toContain(said)
    expect(shown('small')).toContain('Small $79 a month For the whole school. Or $790 a year, which saves you $158.')
    expect(shown('large')).toContain('Large $275 a month For the whole school. Or $2,750 a year, which saves you $550.')
  })

  it('a school over 300 has no price of ours, and can still start free', () => {
    const html = renderToStaticMarkup(createElement(PricePicker, { choices: PRICE_CHOICES, startWith: 'bigger', from: 'test' }))
    expect(text(html)).toContain('Over 300 students Let’s talk We agree on a price with you, with the same features. Talk to us You can also start free for 30 days while we talk.')
    expect(html).toContain('href="/contact"')
    expect(html).toContain('href="/start"')
  })

  it('no other price is written anywhere the website reads from', () => {
    const allowed = new Set(PLANS.flatMap((p) => [formatPrice(p.monthlyCents), formatPrice(p.annualCents)]))
    const said = [PRICE_ANSWER, PRICING_DESCRIPTION, ...SIGNUP_COPY.start.benefits].join(' ').match(/\$[\d,.]*\d/g) ?? []
    expect(said.length).toBeGreaterThan(6)
    expect(said.filter((price) => !allowed.has(price))).toEqual([])
    expect(SIGNUP_COPY.start.benefits[0]).toBe('Free for 30 days, then from $79 a month')
  })

  it('search engines read the same range', () => {
    expect(pricedSoftwareSchema.offers).toMatchObject({ priceCurrency: 'CAD', lowPrice: '79', highPrice: '275', offerCount: 3 })
  })

  it('never a dash, and never a card for the trial', () => {
    for (const copy of [PRICE_ANSWER, PRICING_DESCRIPTION]) {
      expect(copy).not.toContain('—')
      expect(copy).toMatch(/free for 30 days, with no card/)
    }
  })
})

describe('/pricing', () => {
  it('is a page of the website: listed, in the sitemap, and never a school’s', () => {
    expect(MARKETING_PAGES).toContain('/pricing')
    expect(sitemap().map((p) => p.url)).toContain('https://schoolmule.ca/pricing')
    expect(isWebsiteSection('pricing')).toBe(true)
    expect(isPublicFormPath('/pricing/form')).toBe(false)
    expect(isPublicShopPath('/pricing/shop')).toBe(false)
  })

  it('opens signed out, and every website page behaves the same', () => {
    const nobody = { id: null, role: null, isVerifiedEmail: false, isVerifiedSchool: false }
    expect(resolveRedirect('/pricing', { hasToken: false, user: nobody })).toBeNull()
    // The free timetable generator is a tool, not a way in: someone signed in may use it too, so it never sends them home.
    const forSignedInToo: string[] = ['/timetable-generator']
    expect(MARKETING_PAGES.filter((p) => !WEBSITE_PATHS.includes(p) && !forSignedInToo.includes(p))).toEqual([])
    expect(WEBSITE_PATHS.filter((p) => forSignedInToo.includes(p))).toEqual([])
    expect(MARKETING_PAGES.map((p) => p.split('/')[1]).filter((s) => s && !isWebsiteSection(s))).toEqual([])
  })
})

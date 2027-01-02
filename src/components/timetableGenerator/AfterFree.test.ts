// The page after 3 free timetables: the school's price is the website's own (lib/marketing/pricing,
// lib/billing), never typed here, and both ways on (Move my school, Start your school) are said truly.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { PLANS, formatPrice } from '@/lib/billing'
import { FREE_LINE, PRICING_PATH } from '@/lib/marketing/pricing'
import { mapleSetup } from '@/test/timetableFixtures'
import AfterFree, { type AfterFreeProps } from './AfterFree'
import { AFTER, TEMPLATE_COPY } from './copy'
import type { FlowService } from './flowService'

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')

const service = { moveRequest: vi.fn(), wantMore: vi.fn() } as unknown as FlowService

const render = (over: Partial<AfterFreeProps> = {}) => {
  const setup = over.setup ?? mapleSetup()
  return renderToStaticMarkup(createElement(AfterFree, {
    setup, copy: TEMPLATE_COPY[setup.template], service, used: true, runsLeft: 0, made: 3, onOpenTimetables: () => {}, ...over,
  }))
}

describe('After 3, for a school', () => {
  const html = render()
  const said = text(html)

  it('says the price from the plans themselves: from the smallest plan, a month, for the whole school', () => {
    const lowest = formatPrice(Math.min(...PLANS.map((p) => p.monthlyCents)))
    expect(said).toContain(`From ${lowest}`)
    expect(said).toContain('From $79')
    expect(said).toContain('a month for the whole school, by how many students you have')
    expect(said).toContain(FREE_LINE)
  })

  it('has no placeholder and no price per student', () => {
    expect(said).not.toContain('[PRICE]')
    expect(said).not.toMatch(/per student/i)
    expect(said).not.toContain('No card today')
  })

  it('keeps Move my school, and offers starting the school now and the plans', () => {
    expect(said).toContain(AFTER.move)
    expect(said).toContain(AFTER.startTitle)
    expect(html).toContain('href="/start"')
    expect(html).toContain(`href="${PRICING_PATH}"`)
    expect(said).toContain(AFTER.plans)
  })

  it('ties what comes along to moving, and never says Start your school brings the setup', () => {
    expect(said).toContain(AFTER.carryTitle)
    expect(AFTER.carryTitle).toMatch(/move/i)
    expect(AFTER.lead).toMatch(/^Keep going on SchoolMule\. Move your school/)
    expect(AFTER.browseLead).toMatch(/^Move your school/)
    expect(AFTER.startText).not.toMatch(/comes with you|carr|bring/i)
  })

  it('says the same when a school only looks at what is included', () => {
    const browse = text(render({ used: false, made: 1, runsLeft: 2 }))
    expect(browse).toContain(AFTER.browseTitle)
    expect(browse).toContain('From $79')
    expect(browse).toContain(FREE_LINE)
  })
})

describe('After 3, for a camp, an event or a league', () => {
  it('keeps its own words: more schedules are on their way, with no price and no school to start', () => {
    const html = render({ setup: { ...mapleSetup(), template: 'camp' }, copy: TEMPLATE_COPY.camp })
    const said = text(html)
    expect(said).toContain(AFTER.moreTitle)
    expect(said).toContain(AFTER.moreLead)
    expect(AFTER.moreLead).toMatch(/on its way/)
    expect(said).not.toMatch(/\$\d/)
    expect(html).not.toContain('href="/start"')
    expect(said).not.toContain(FREE_LINE)
  })
})

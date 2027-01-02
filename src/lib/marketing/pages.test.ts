// The guides, the comparisons and the pages for each kind of school: that every one is reachable, listed, says what
// Google can show whole, and only links to pages that exist.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import sitemap from '@/app/sitemap'
import { COMPARISONS } from '@/components/marketing/compare'
import ComparisonBody, { comparisonContents } from '@/components/marketing/compare/ComparisonBody'
import { GUIDES } from '@/components/marketing/guides'
import { PLANS, formatPrice } from '@/lib/billing'
import { isPublicFormPath } from '@/lib/authRouting'
import { emptyBoxSums } from './emptyBox'
import { highSchoolMessage } from './highSchoolMessage'
import { TITLE_LIMIT } from './seo'
import { FEATURE_LINKS, MARKETING_PAGES, OPEN_PAGES, PAGE_UPDATED, RESOURCE_LINKS, SCHOOL_LINKS, longDate } from './site'
import { PUBLISHED_PRICES, USD_TO_CAD, YEARLY_COSTS, costText } from './softwarePrices'

const PAGES: readonly string[] = [...MARKETING_PAGES, ...OPEN_PAGES]
const APP = path.join(process.cwd(), 'src/app/(prelogin)')
const hasOwnFile = (page: string) => existsSync(path.join(APP, page, 'page.tsx'))

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node)
const ids = (markup: string) => [...markup.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
const links = (markup: string) => [...markup.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
const ourLinks = (markup: string) => links(markup).filter((h) => h.startsWith('/')).map((h) => h.split('#')[0])

const articles = [
  ...GUIDES.map((g) => ({ path: g.path, title: g.metaTitle, description: g.description, contents: g.contents, body: html(createElement(g.Body)) })),
  ...COMPARISONS.map((c) => ({
    path: c.path, title: c.metaTitle, description: c.description, contents: comparisonContents(c), body: html(createElement(ComparisonBody, { data: c })),
  })),
]

describe('the website’s pages', () => {
  it('every page listed exists, and is in the sitemap once with its date', () => {
    const made = new Set<string>([...articles.map((a) => a.path), '/for/school-leaders', '/for/teachers', '/for/parents', '/for/students'])
    expect(PAGES.filter((p) => !hasOwnFile(p) && !made.has(p))).toEqual([])
    const urls = sitemap().map((p) => p.url)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.length).toBe(PAGES.length)
    expect(Object.keys(PAGE_UPDATED).sort()).toEqual([...PAGES].sort())
  })

  it('every page made for one kind of school is listed', () => {
    const made = readdirSync(path.join(APP, 'for')).filter((f) => f.endsWith('-schools')).map((f) => `/for/${f}`)
    expect(made.length).toBe(6)
    expect(made.filter((p) => !PAGES.includes(p))).toEqual([])
    expect([...SCHOOL_LINKS, ...FEATURE_LINKS, ...RESOURCE_LINKS].map((l) => l.href).filter((h) => !PAGES.includes(h))).toEqual([])
  })

  it('a guide or a comparison is never read as a school’s own form', () => {
    expect(articles.map((a) => a.path).filter(isPublicFormPath)).toEqual([])
  })
})

describe('guides and comparisons', () => {
  it.each(articles)('$path: a title and a description Google can show whole', ({ title, description }) => {
    expect(title.length).toBeLessThanOrEqual(TITLE_LIMIT)
    expect(description.length).toBeGreaterThan(110)
    expect(description.length).toBeLessThanOrEqual(160)
  })

  it.each(articles)('$path: its contents list matches its headings, and its links work', ({ contents, body }) => {
    expect(ids(body).filter((id) => contents.some((c) => c.id === id))).toEqual(contents.map((c) => c.id))
    const missing = ourLinks(body).filter((h) => h !== '/start' && !PAGES.includes(h) && !existsSync(path.join(process.cwd(), 'public', h)))
    expect(missing).toEqual([])
  })

  it.each(articles)('$path: no dash in its words', ({ body }) => {
    expect(body.replace(/<[^>]*>/g, ' ')).not.toMatch(/[—–]/)
  })

  it('a comparison links to the other company, and says when to choose it first', () => {
    for (const c of COMPARISONS) {
      const body = html(createElement(ComparisonBody, { data: c }))
      expect(links(body).filter((h) => h.startsWith('https://')).length).toBeGreaterThanOrEqual(4)
      expect(body.indexOf('id="choose-them"')).toBeLessThan(body.indexOf('id="choose-us"'))
      expect(body).toContain('We make SchoolMule.')
      expect(body).not.toMatch(/they don’t have|doesn’t have|the only|cheapest|the best/i)
    }
  })
})

describe('pages about one part of SchoolMule, or one kind of school', () => {
  const made = [...readdirSync(path.join(APP, 'features'), { withFileTypes: true })].filter((f) => f.isDirectory()).map((f) => `/features/${f.name}`)
  const schools = readdirSync(path.join(APP, 'for')).filter((f) => f.endsWith('-schools')).map((f) => `/for/${f}`)

  it('the menu has every page under /features', () => {
    expect(FEATURE_LINKS.map((l) => l.href).sort()).toEqual(made.sort())
  })

  it.each([...made, ...schools])('%s: Google can show its title and description whole, its links work, and it has no dash', async (page) => {
    const { default: Page, metadata } = await import(/* @vite-ignore */ path.join(APP, page, 'page.tsx'))
    const title = typeof metadata.title === 'string' ? `${metadata.title} - SchoolMule` : metadata.title.absolute
    expect(title.length).toBeLessThanOrEqual(TITLE_LIMIT)
    expect(metadata.description.length).toBeGreaterThan(110)
    expect(metadata.description.length).toBeLessThanOrEqual(160)
    expect(metadata.alternates.canonical).toBe(`https://schoolmule.ca${page}`)

    const body = html(createElement(Page))
    expect(body.match(/<h1/g)).toHaveLength(1)
    const missing = ourLinks(body).filter((h) => h !== '/start' && !PAGES.includes(h) && !existsSync(path.join(process.cwd(), 'public', h)))
    expect(missing).toEqual([])
    const pictures = [...body.matchAll(/url=(%2F[^&"]+)/g)].map((m) => decodeURIComponent(m[1]))
    expect(pictures.filter((src) => !existsSync(path.join(process.cwd(), 'public', src)))).toEqual([])
    expect(body.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]*>/g, ' ')).not.toMatch(/[—–]/)
  })

  it('what an empty box does to a mark, by hand', () => {
    // Quizzes: (18 + 16) / 40 = 85%, or (18 + 16 + 0) / 60 = 56.7%.
    // Term: 25 of quizzes, 15 × 90%, 20 × 85%, 40 × 80%.
    expect(emptyBoxSums('blank')).toEqual({ quizzes: '85.0%', term: '83.8%' })
    expect(emptyBoxSums('excused')).toEqual({ quizzes: '85.0%', term: '83.8%' })
    expect(emptyBoxSums('missing')).toEqual({ quizzes: '56.7%', term: '76.7%' })
  })
})

// The phone app shows these on its own product page and loads them from this
// website, by these names (schoolmule-mobile src/lib/marketing/features.ts).
// A phone with an older version keeps asking for them: change what is in a
// picture, never its name.
it('the pictures the installed app loads are still here', () => {
  const screens = [
    'admin-approvals', 'admin-calendar', 'admin-messages', 'admin-report-cards', 'admin-schedule', 'admin-staff', 'admin-users',
    'parent-ask', 'parent-dashboard', 'parent-summary', 'student-feedback', 'student-quiz',
    'teacher-attendance', 'teacher-gradebook', 'teacher-published', 'teacher-reply',
  ].map((n) => `screens/${n}.jpg`)
  const reports = ['report-card-grade5-p2', 'kindergarten-report'].map((n) => `reports/${n}.jpg`)
  expect([...screens, ...reports].filter((f) => !existsSync(path.join(process.cwd(), 'public/marketing', f)))).toEqual([])
})

describe('what other software costs', () => {
  const row = (key: string) => YEARLY_COSTS.find((c) => c.key === key)!
  const sums = (key: string) => ([40, 100, 200] as const).map((n) => costText(row(key), n))

  it('the sums, by hand at the rate on the page', () => {
    expect(USD_TO_CAD).toBe(1.4434)
    // US$99 × 12 = 1,188; US$189 × 12 = 2,268.
    expect(sums('dreamclass')).toEqual(['$1,715', '$1,715', '$3,274'])
    // US$149 × 12 = 1,788; US$279 × 12 = 3,348.
    expect(sums('dreamclass-monthly')).toEqual(['$2,581', '$2,581', '$4,833'])
    expect(sums('gradelink')).toEqual(['from $2,165', 'ask', 'ask'])
  })

  it('ours are the plans’ own prices', () => {
    expect(sums('schoolmule')).toEqual(['$790', '$1,790', '$2,750'])
    expect(sums('schoolmule-monthly')).toEqual(['$948', '$2,148', '$3,300'])
    const ours = PUBLISHED_PRICES.find((p) => p.key === 'schoolmule')!
    for (const p of PLANS) expect(ours.published).toContain(formatPrice(p.monthlyCents))
  })

  it('every price links to where it was read, and ours is called ours', () => {
    expect(PUBLISHED_PRICES.filter((p) => p.key !== 'schoolmule' && !p.href.startsWith('https://'))).toEqual([])
    expect(PUBLISHED_PRICES.at(-1)!.name).toContain('ours')
  })
})

describe('high school', () => {
  const words = readFileSync(path.join(APP, 'high-school/page.tsx'), 'utf8')

  it('says it isn’t ready', () => {
    expect(words).toContain('it isn’t ready to use')
    expect(words).toContain('No. There are no credits, course codes, transcripts or secondary report cards yet.')
  })

  it('sends what a school told us, and whether it asked to hear more', () => {
    const answers = { school: 'Brightwater', role: '', credits: 'We’re applying', terms: 'Semesters', students: '40', now: ' Excel ', notify: false }
    expect(highSchoolMessage(answers)).toBe(
      'From the high school page.\n\nSchool: Brightwater\nGrants OSSD credits: We’re applying\nYear: Semesters\nStudents, high school grades: 40\nEmail me when it opens: No\n\nWhat they use now, and the worst part of it:\nExcel',
    )
    expect(highSchoolMessage({ ...answers, notify: true })).toContain('Email me when it opens: Yes')
  })
})

it('a date in words', () => {
  expect(longDate('2027-01-02')).toBe('January 2, 2027')
})

// What other school software costs, for the cost guide and the comparison
// pages. Every price is the company's own, read from the page linked here on
// PRICES_CHECKED. Read them all again each term, then change the date: an old
// price on a comparison page is unfair to them and wrong for the reader.
//
// Sources and exact quotes: docs/research/organic-growth/notes/
// 03-competitor-public-facts.md, in the workspace's own docs folder.

import { PLANS, formatPrice } from '@/lib/billing'

export const PRICES_CHECKED = '2027-01-02'

/** The Bank of Canada's rate for December 31, 2026. */
export const USD_TO_CAD = 1.4434
export const RATE_URL = 'https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/'

/** The three schools the guide and the comparisons do the sums for. */
export const SCHOOL_SIZES = [40, 100, 200] as const
export type SchoolSize = (typeof SCHOOL_SIZES)[number]

export interface SoftwarePrice {
  key: string
  name: string
  href: string
  how: string
  published: string
}

const ourPlan = (students: number) => PLANS.find((p) => students <= p.maxStudents)!
const [small, medium, large] = PLANS.map((p) => formatPrice(p.monthlyCents))

/** In the order the guide lists them. Ours is last, and says it is ours. */
export const PUBLISHED_PRICES: SoftwarePrice[] = [
  {
    key: 'dreamclass',
    name: 'DreamClass',
    href: 'https://www.dreamclass.io/pricing/',
    how: 'By school size',
    published: 'Up to 100 students: US$99 a month paid yearly, or US$149 month to month. Up to 300: US$189 or US$279. No set-up fee.',
  },
  {
    key: 'gradelink',
    name: 'Gradelink',
    href: 'https://gradelink.com/faqs/',
    how: 'By quote',
    published: 'Starts at US$125 a month, plus a one-time start-up fee.',
  },
  {
    key: 'schoolcues',
    name: 'SchoolCues',
    href: 'https://www.schoolcues.com/canadian-schools',
    how: 'By school size, paid yearly',
    published: 'The plan with report cards: C$79 a month for up to 10 students on its Canadian page, and US$139 a month for 31 to 40 on its US one. Above 40, after a demo.',
  },
  {
    key: 'schoolinsight',
    name: 'SchoolInsight',
    href: 'https://www.teacherease.com/pricing.aspx',
    how: 'By student, yearly',
    published: 'Core system: US$7.83 a student for 1 to 99 students, US$6.50 for 100 to 249. Online registration is extra.',
  },
  {
    key: 'quickschools',
    name: 'QuickSchools',
    href: 'https://www.quickschools.com/quickschools/pricing',
    how: 'By student, monthly',
    published: 'US$1.49 a student on the plan that includes report cards, with a 30-student minimum.',
  },
  {
    key: 'sycamore',
    name: 'Sycamore',
    href: 'https://sycamoreleaf.com/pricing/',
    how: 'By student, monthly',
    published: 'US$4 a student, everything included. 18-month minimum, and onboarding from US$2,500.',
  },
  {
    key: 'transparent-classroom',
    name: 'Transparent Classroom (Montessori)',
    href: 'https://www.transparentclassroom.com/pricing',
    how: 'By child, monthly',
    published: 'US$2 a child. Nothing in months you are closed.',
  },
  {
    key: 'montessori-compass',
    name: 'Montessori Compass (Montessori)',
    href: 'https://www.montessoricompass.com/canada/',
    how: 'By child',
    published: 'C$2.50 a child each month, or C$24 a child each year.',
  },
  {
    key: 'schoolmule',
    name: 'SchoolMule (ours; Ontario, JK to Grade 12)',
    href: '/pricing',
    how: 'By school size',
    published: `C${small} a month under 50 students, C${medium} for 50 to 150, C${large} for 151 to 300. Pay by the year and it is ten months’ price.`,
  },
]

const usd = (perYear: number) => Math.round(perYear * USD_TO_CAD)

/** One year for each school size, in whole Canadian dollars, before tax and set-up fees. Null: they ask you to get a quote. */
export interface YearlyCost {
  key: string
  name: string
  cost: (students: SchoolSize) => number | null
  /** The price is where they start, not what you would pay. */
  from?: boolean
}

export const YEARLY_COSTS: YearlyCost[] = [
  { key: 'schoolinsight', name: 'SchoolInsight, core only', cost: (n) => usd(n * (n < 100 ? 7.83 : 6.5)) },
  { key: 'dreamclass', name: 'DreamClass, paid yearly', cost: (n) => usd((n <= 100 ? 99 : 189) * 12) },
  { key: 'dreamclass-monthly', name: 'DreamClass, month to month', cost: (n) => usd((n <= 100 ? 149 : 279) * 12) },
  { key: 'schoolmule', name: 'SchoolMule, paid yearly', cost: (n) => ourPlan(n).annualCents / 100 },
  { key: 'schoolmule-monthly', name: 'SchoolMule, month to month', cost: (n) => (ourPlan(n).monthlyCents * 12) / 100 },
  { key: 'quickschools', name: 'QuickSchools, report card plan', cost: (n) => usd(Math.max(n, 30) * 1.49 * 12) },
  { key: 'montessori-compass', name: 'Montessori Compass, paid yearly', cost: (n) => n * 24 },
  { key: 'transparent-classroom', name: 'Transparent Classroom, 10 months', cost: (n) => usd(n * 2 * 10) },
  { key: 'gradelink', name: 'Gradelink, starting price', cost: (n) => (n === 40 ? usd(125 * 12) : null), from: true },
  { key: 'schoolcues', name: 'SchoolCues, US price', cost: (n) => (n === 40 ? usd(139 * 12) : null) },
  { key: 'sycamore', name: 'Sycamore', cost: (n) => usd(n * 4 * 12) },
]

/** "$1,715", "from $2,165", or "ask". */
export const costText = ({ cost, from }: YearlyCost, students: SchoolSize): string => {
  const dollars = cost(students)
  if (dollars === null) return 'ask'
  return `${from ? 'from ' : ''}$${dollars.toLocaleString('en-CA')}`
}

export const yearlyCosts = (...keys: string[]): YearlyCost[] => keys.map((k) => YEARLY_COSTS.find((c) => c.key === k)!)

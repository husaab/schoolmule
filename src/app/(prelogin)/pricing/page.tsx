import type { Metadata } from 'next'
import {
  AcademicCapIcon, BellAlertIcon, BookOpenIcon, CalendarDaysIcon, ChartBarIcon, ChatBubbleLeftRightIcon, ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon, ClockIcon, DocumentChartBarIcon, IdentificationIcon, InboxIcon, MegaphoneIcon, ShoppingBagIcon, TableCellsIcon,
  TrophyIcon,
} from '@heroicons/react/20/solid'
import DemoLink from '@/components/marketing/DemoLink'
import Faq, { type FaqItem } from '@/components/marketing/Faq'
import FounderNote from '@/components/marketing/FounderNote'
import JsonLd from '@/components/marketing/JsonLd'
import PricePicker from '@/components/marketing/PricePicker'
import StartLink from '@/components/marketing/StartLink'
import TrialTimeline from '@/components/marketing/TrialTimeline'
import { Accent, ArrowDisc, Container, H1, H2, Lead, Section, TextLink, cx } from '@/components/marketing/ui'
import type { Tone } from '@/components/shell/areas'
import { ANNUAL_PRICES, PRICE_CHOICES, PRICING_DESCRIPTION, PRICING_PATH, pricedSoftwareSchema } from '@/lib/marketing/pricing'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'
import { USAGE_CLAIM, VIEW_COLOURS, type ViewKey } from '@/lib/marketing/site'

// What SchoolMule costs, what happens after the 30 free days, and what every
// plan has. Every price comes from lib/billing; say only what the billing page
// and the backend really do.

export const metadata: Metadata = pageMetadata({ title: 'School Management Software Pricing in CAD', description: PRICING_DESCRIPTION, path: PRICING_PATH })

type Included = [Tone, typeof BookOpenIcon, string]

// What a new school has from its first day, with the app's own icon and colour
// for each (components/shell/areas). Leave out anything that is switched on
// school by school, like Muley and the Media Library: "every plan" wouldn't be
// true of it.
const INCLUDED: { view: ViewKey; title: string; items: Included[] }[] = [
  {
    view: 'teachers',
    title: 'Teachers',
    items: [
      ['blue', BookOpenIcon, 'Gradebook'],
      ['green', ClipboardDocumentCheckIcon, 'Attendance'],
      ['orange', AcademicCapIcon, 'Assignments and quizzes'],
      ['pink', InboxIcon, 'Messages with parents'],
      ['pink', DocumentChartBarIcon, 'Report card comments'],
      ['teal', CalendarDaysIcon, 'Their own timetable'],
    ],
  },
  {
    view: 'leaders',
    title: 'The office',
    items: [
      ['pink', DocumentChartBarIcon, 'Report cards, JK to Grade 12'],
      ['orange', TableCellsIcon, 'Timetable planner'],
      ['blue', IdentificationIcon, 'Staff hours and check-in'],
      ['orange', ClipboardDocumentListIcon, 'Online forms with signatures'],
      ['navy', BellAlertIcon, 'School bells'],
      ['amber', TrophyIcon, 'Certificates'],
    ],
  },
  {
    view: 'parents',
    title: 'Parents',
    items: [
      ['blue', BookOpenIcon, 'Grades and feedback'],
      ['pink', InboxIcon, 'Messages with teachers'],
      ['sky', MegaphoneIcon, 'Announcements'],
      ['indigo', ClockIcon, 'Parent–teacher meetings'],
      ['teal', CalendarDaysIcon, 'School calendar'],
      ['orange', ShoppingBagIcon, 'School shop'],
    ],
  },
  {
    view: 'students',
    title: 'Students',
    items: [
      ['green', ClipboardDocumentCheckIcon, 'What’s due'],
      ['orange', AcademicCapIcon, 'Classwork and quizzes'],
      ['blue', ChartBarIcon, 'Their grades'],
      ['sky', ChatBubbleLeftRightIcon, 'Feedback on their work'],
    ],
  },
]

const FAQ: FaqItem[] = [
  {
    q: 'Do we need a card to start?',
    a: 'No. Starting takes your email and a few details about your school. You only enter a card when you choose a plan.',
  },
  {
    q: 'Who counts as a student?',
    a: 'Only your students. Parents, teachers and office staff don’t count, however many there are.',
  },
  {
    q: 'What if our school grows?',
    a: 'When you have more students than your plan is for, we ask you to move up to the next one. Nothing stops working meanwhile.',
  },
  {
    q: 'Can we pay by the year?',
    a: `Yes. A year costs the same as ten months, so two months are free: ${ANNUAL_PRICES}, by the size of your school.`,
  },
  {
    q: 'How do we pay?',
    a: 'By card, here in SchoolMule. Card details go straight to Stripe, our payment provider. SchoolMule never sees your card number. Your invoices are on your school’s Plan and billing page.',
  },
  {
    q: 'Can we stop?',
    a: 'Yes, at any time, from your school’s Plan and billing page. Your plan runs to the end of the time you have paid for. A plan cancelled before its first payment ends straight away. After that your school is read-only, and nothing is deleted.',
  },
  {
    q: 'Are taxes included?',
    a: 'No. Prices are in Canadian dollars, plus applicable taxes.',
  },
]

export default function PricingPage() {
  return (
    <>
      <JsonLd data={[pricedSoftwareSchema, breadcrumbSchema([{ name: 'Pricing', path: PRICING_PATH }])]} />

      <section aria-labelledby="pricing-title" className="bg-mist pb-16 pt-24 sm:pb-20 sm:pt-32 lg:pt-36">
        <Container>
          <PricePicker choices={PRICE_CHOICES} startWith="medium" from="pricing">
            <div className="grid justify-items-start gap-4 sm:gap-6">
              <H1 id="pricing-title">
                Simple prices for <Accent className="text-brand-ink">small schools.</Accent>
              </H1>
              <Lead className="max-sm:hidden">
                Every plan has every feature. You pay by the size of your school, and the first 30 days are free.
              </Lead>
              <Lead className="sm:hidden">Every feature, free for 30 days.</Lead>
            </div>
          </PricePicker>
        </Container>
      </section>

      <TrialTimeline />

      <Section tone="mist" labelledBy="included-title">
        <Container>
          <div className="mb-10 grid max-w-3xl gap-4">
            <H2 id="included-title">Every feature, in every plan.</H2>
            <Lead>A school of 20 gets the same SchoolMule as a school of 300. There is an app for iPhone and Android too.</Lead>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {INCLUDED.map(({ view, title, items }) => (
              <div key={view} className="grid content-start gap-4 rounded-[1.4rem] bg-white px-5.5 pb-6.5 pt-6">
                <h3 className={cx('text-xl font-semibold', VIEW_COLOURS[view].text)}>{title}</h3>
                <ul className="grid gap-3">
                  {items.map(([tone, Icon, name]) => (
                    <li key={name} className="flex items-center gap-3 leading-tight text-ink">
                      <span data-tone={tone} aria-hidden className="area-tile grid size-8 shrink-0 place-items-center rounded-[10px] text-white">
                        <Icon className="size-5" />
                      </span>
                      <span className="text-balance">{name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3">
            <TextLink href="/product">See how SchoolMule works</TextLink>
            <TextLink href="/guides/school-management-software-cost">What other school software costs</TextLink>
          </div>
        </Container>
      </Section>

      <Section labelledBy="pricing-founder-title">
        <Container>
          <h2 id="pricing-founder-title" className="sr-only">Who builds SchoolMule</h2>
          <FounderNote note={USAGE_CLAIM} className="max-w-5xl" />
        </Container>
      </Section>

      <Section labelledBy="pricing-faq-title" className="pt-0 sm:pt-0 lg:pt-0">
        <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="grid content-start gap-4">
            <H2 id="pricing-faq-title">Questions about paying.</H2>
            <p className="text-slate-600">
              Something else? <TextLink href="/contact">Ask us</TextLink>
            </p>
          </div>
          <Faq items={FAQ} />
        </Container>
      </Section>

      <section aria-labelledby="pricing-cta" className="bg-leaders py-16 text-white sm:py-24">
        <Container className="flex flex-wrap items-center justify-between gap-x-12 gap-y-7">
          <div className="grid gap-3.5">
            <h2 id="pricing-cta" className="text-balance text-[2.3rem] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[3.25rem]">
              Start your school today.
            </h2>
            <p className="text-lg text-[#d7e8ef]">All it takes is your email and a few details about your school.</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <StartLink
              from="pricing-closer"
              variant="plain"
              className="group inline-flex min-h-14 items-center gap-3 rounded-full bg-white py-1.5 pl-7 pr-2.5 text-lg font-semibold text-leaders transition-[background-color,transform] duration-200 ease-film hover:bg-mist active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
            >
              Start your school free
              <ArrowDisc tone="dark" />
            </StartLink>
            <DemoLink
              from="pricing-closer"
              variant="plain"
              className="rounded-sm font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
            />
          </div>
        </Container>
      </section>
    </>
  )
}

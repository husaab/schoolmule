import type { Metadata } from 'next'
import CtaBand from '@/components/marketing/CtaBand'
import Faq, { type FaqItem } from '@/components/marketing/Faq'
import JsonLd from '@/components/marketing/JsonLd'
import PricingPlans from '@/components/marketing/PricingPlans'
import { Accent, Container, H1, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { CLASSROOM, COMMUNICATION, OPERATIONS, REPORTING } from '@/lib/marketing/features'
import { ANNUAL_PRICES, PRICING_DESCRIPTION, PRICING_PATH, pricedSoftwareSchema } from '@/lib/marketing/pricing'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'

// What SchoolMule costs, what happens after the 30 free days, and what every
// plan has. Every price comes from lib/billing; say only what the billing page
// and the backend really do.

export const metadata: Metadata = pageMetadata({ title: 'Pricing', description: PRICING_DESCRIPTION, path: PRICING_PATH })

const AFTER = [
  ['30 days, free', 'Your school works from the first day, with your own students and staff. No card needed.'],
  ['Choose a plan', 'We remind you a week before your free days end. Pay by card, by the month or by the year.'],
  ['Seven more days', 'If you need longer to decide, you have another week. After that your school is read-only until you choose. Everyone can still sign in and see everything, and nothing is deleted.'],
]

const INCLUDED = [
  { title: 'In the classroom', features: CLASSROOM },
  { title: 'With families', features: COMMUNICATION },
  { title: 'Report cards', features: REPORTING },
  { title: 'In the office', features: OPERATIONS },
]

const FAQ: FaqItem[] = [
  {
    q: 'Do we need a card to start?',
    a: 'No. Starting takes your email and your school’s name. You only enter a card when you choose a plan.',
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

      <section aria-labelledby="pricing-title" className="bg-gradient-to-b from-mist via-mist to-white pb-16 pt-28 sm:pb-24 sm:pt-36 lg:pt-40">
        <Container className="grid gap-12">
          <div className="grid max-w-3xl justify-items-start gap-6">
            <H1 id="pricing-title" className="mk-lift">
              Simple prices for <Accent className="text-brand-ink">small schools.</Accent>
            </H1>
            <Lead className="mk-rise mk-rise-2">
              Free for 30 days, with no card. After that, one price for the whole school, by how many students you have.
            </Lead>
          </div>
          <div className="mk-rise mk-rise-3">
            <PricingPlans from="pricing" headingLevel="h2" />
          </div>
        </Container>
      </section>

      <Section labelledBy="after-title" className="pt-8 sm:pt-12 lg:pt-12">
        <Container>
          <H2 id="after-title" className="mb-12 max-w-3xl">What happens after 30 days.</H2>
          <ol className="grid gap-10 md:grid-cols-3">
            {AFTER.map(([title, body], i) => (
              <li key={title} className="grid content-start gap-3">
                <span aria-hidden className="grid size-10 place-items-center rounded-full bg-ink text-sm font-semibold text-white tabular-nums">{i + 1}</span>
                <h3 className="text-xl font-semibold text-ink">{title}</h3>
                <p className="leading-relaxed text-slate-600">{body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      <Section tone="mist" labelledBy="included-title">
        <Container>
          <div className="mb-10 grid max-w-3xl gap-4">
            <H2 id="included-title">Every feature, in every plan.</H2>
            <Lead>A small school gets the same SchoolMule as a big one.</Lead>
          </div>
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {INCLUDED.map((group) => (
              <div key={group.title} className="border-t-2 border-brand pt-5">
                <h3 className="mb-3 text-lg font-semibold text-ink">{group.title}</h3>
                <ul className="grid gap-2 text-slate-600">
                  {group.features.map((f) => <li key={f.title}>{f.title}</li>)}
                </ul>
              </div>
            ))}
          </div>
          <TextLink href="/product" className="mt-10">See how each one works</TextLink>
        </Container>
      </Section>

      <Section labelledBy="pricing-faq-title">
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

      <CtaBand from="pricing" />
    </>
  )
}

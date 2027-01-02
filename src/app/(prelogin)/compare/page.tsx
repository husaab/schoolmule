import type { Metadata } from 'next'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import { A, Bullets } from '@/components/marketing/article/prose'
import { COMPARISONS } from '@/components/marketing/compare'
import { YearTable } from '@/components/marketing/compare/ours'
import CtaBand from '@/components/marketing/CtaBand'
import JsonLd from '@/components/marketing/JsonLd'
import { Accent, Container, H1, H2, Lead, Section } from '@/components/marketing/ui'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'
import { longDate } from '@/lib/marketing/site'
import { PRICES_CHECKED, RATE_URL, USD_TO_CAD } from '@/lib/marketing/softwarePrices'

export const metadata: Metadata = pageMetadata({
  title: 'Compare School Software for Small Private Schools',
  description: 'SchoolMule beside DreamClass, Gradelink, Edsby and Google Classroom: published prices in Canadian dollars, what each one does, and when to choose the other.',
  path: '/compare',
})

export default function ComparePage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Compare', path: '/compare' }])} />
      <section aria-labelledby="compare-title" className="bg-gradient-to-b from-mist to-white pb-16 pt-28 sm:pb-20 sm:pt-36 lg:pt-40">
        <Container className="grid gap-12">
          <div className="grid max-w-3xl gap-6">
            <H1 id="compare-title">Which one suits <Accent className="text-brand-ink">your school?</Accent></H1>
            <Lead>
              We make SchoolMule, and it isn’t right for every school. Each page says when to choose the other one, and links to where we read it.
            </Lead>
          </div>
          <LinkCards links={COMPARISONS.map((c) => ({ href: c.path, title: `SchoolMule and ${c.product}`, text: c.card }))} />
        </Container>
      </section>

      <Section tone="mist" labelledBy="compare-prices-title">
        <Container className="max-w-4xl">
          <H2 id="compare-prices-title">Published prices, side by side.</H2>
          <div className="[&>div]:bg-white">
            <YearTable keys={['dreamclass', 'gradelink', 'schoolmule', 'quickschools', 'sycamore']}>
              Read on {longDate(PRICES_CHECKED)}. US prices are changed at <A href={RATE_URL}>the Bank of Canada’s rate for December 31, 2026</A>, {USD_TO_CAD}.
            </YearTable>
          </div>
        </Container>
      </Section>

      <Section labelledBy="compare-limits-title">
        <Container className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <H2 id="compare-limits-title">Look somewhere else if you need</H2>
          <Bullets>
            <li>Grades 9 to 12, with credits and transcripts. <A href="/high-school">We’re working on it</A>, and it isn’t ready.</li>
            <li>Invoices and tuition payments in the same system. SchoolMule reads tuition from QuickBooks Online.</li>
            <li>Screens in French or Arabic.</li>
            <li>Lesson and observation records for a Montessori classroom. <A href="/for/montessori-schools">Two products do that well</A>.</li>
            <li>Naps, meals and daily photos for a child care centre.</li>
          </Bullets>
        </Container>
      </Section>

      <CtaBand from="compare" />
    </>
  )
}

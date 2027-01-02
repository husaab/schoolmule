import type { Metadata } from 'next'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import CtaBand from '@/components/marketing/CtaBand'
import { GUIDES } from '@/components/marketing/guides'
import { TO } from '@/components/marketing/guides/links'
import JsonLd from '@/components/marketing/JsonLd'
import { Accent, Container, H1, H2, Lead, Section } from '@/components/marketing/ui'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'

export const metadata: Metadata = pageMetadata({
  title: 'Guides for Ontario Private Schools',
  description: 'Plain guides for small private schools in Ontario: how to start one, the records to keep, report cards, and what school software costs. Free, with sources.',
  path: '/guides',
})

export default function GuidesPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Guides', path: '/guides' }])} />
      <section aria-labelledby="guides-title" className="bg-gradient-to-b from-mist to-white pb-16 pt-28 sm:pb-20 sm:pt-36 lg:pt-40">
        <Container className="grid gap-12">
          <div className="grid max-w-3xl gap-6">
            <H1 id="guides-title">Guides for <Accent className="text-brand-ink">small schools.</Accent></H1>
            <Lead>
              The rules, dates and prices a private school in Ontario has to look up sooner or later, in plain words, with a link to every source.
            </Lead>
          </div>
          <LinkCards links={[...GUIDES.map((g) => ({ href: g.path, title: g.headline, text: g.card })), TO.timetable]} />
        </Container>
      </section>
      <Section labelledBy="guides-compare-title" className="pt-0 sm:pt-0 lg:pt-4">
        <Container>
          <H2 id="guides-compare-title" className="mb-8">Choosing software</H2>
          <LinkCards links={[TO.compare, TO.pricing, TO.privateSchools]} />
        </Container>
      </Section>
      <CtaBand from="guides" />
    </>
  )
}

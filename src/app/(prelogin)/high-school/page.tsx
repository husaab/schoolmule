import type { Metadata } from 'next'
import { A } from '@/components/marketing/article/prose'
import Faq, { type FaqItem } from '@/components/marketing/Faq'
import HighSchoolForm from '@/components/marketing/HighSchoolForm'
import JsonLd from '@/components/marketing/JsonLd'
import { Tray } from '@/components/marketing/frames'
import { Accent, Container, H1, H2, Lead, Pill, Section } from '@/components/marketing/ui'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'

// Grades 9 to 12 are not built. This page says so first, and collects what
// high schools need. Rewrite it the day they open: until then, never describe
// a part of it as something a school can use.

export const metadata: Metadata = pageMetadata({
  title: 'SchoolMule for Ontario High Schools (Coming)',
  description: 'SchoolMule is adding Grades 9 to 12: courses, credits, report cards and transcripts. It isn’t ready yet. Tell us what your school needs, and hear first.',
  path: '/high-school',
})

const PLANNED = [
  'Courses and classes by semester, with course codes',
  'Marks that are locked once they’re reported',
  'Credits, and each student’s progress toward the diploma',
  'Ontario secondary report cards',
  'Transcripts',
]

const FAQ: FaqItem[] = [
  {
    q: 'Can we use SchoolMule for our high school now?',
    a: 'No. There are no credits, course codes, transcripts or secondary report cards yet.',
  },
  {
    q: 'We have JK to Grade 12. Can we start with the lower grades?',
    a: 'Yes. JK to Grade 8 work today, free for 30 days. You would keep your current system for Grades 9 to 12.',
  },
  {
    q: 'What will it cost?',
    a: 'We haven’t set a price for high school.',
  },
  {
    q: 'Will it send our data to OnSIS?',
    a: 'Not at first. Tell us if you need it, because it decides what we build after transcripts.',
  },
]

export default function HighSchoolPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'High schools', path: '/high-school' }])} />
      <section aria-labelledby="hs-title" className="bg-gradient-to-b from-mist via-white to-white pb-20 pt-28 sm:pb-24 sm:pt-36 lg:pt-40">
        <Container className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
          <div className="grid content-start justify-items-start gap-6">
            <Pill dot="bg-parents">Not ready yet</Pill>
            <H1 id="hs-title" className="text-[2.5rem] sm:text-[3.4rem] lg:text-[3.6rem]">
              Grades 9 to 12 <Accent className="text-brand-ink">are coming.</Accent>
            </H1>
            <Lead>
              SchoolMule runs JK to Grade 8 in Ontario schools today. We’re working on the high school part, and it isn’t ready to use.
            </Lead>
            <div className="w-full border-t border-hairline pt-6">
              <h2 className="text-xl font-semibold text-ink">What’s planned, in this order</h2>
              <ol className="mt-4 grid gap-3">
                {PLANNED.map((p, i) => (
                  <li key={p} className="flex gap-4 text-lg leading-relaxed text-slate-700">
                    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-base font-bold tabular-nums text-brand-ink">{i + 1}</span>
                    {p}
                  </li>
                ))}
              </ol>
              <p className="mt-6 leading-relaxed text-slate-600">
                We’d rather not give a date and miss it. Only the Ministry can let a school grant credits, after its own inspection, and no software changes that.
              </p>
            </div>
          </div>
          <Tray>
            <div className="p-6 sm:p-8">
              <h2 className="mb-2 text-2xl font-semibold tracking-[-0.02em] text-ink">Tell us what your school needs</h2>
              <p className="mb-6 leading-relaxed text-slate-600">It goes to the person who builds SchoolMule, and it decides what we build first.</p>
              <HighSchoolForm />
            </div>
          </Tray>
        </Container>
      </section>

      <Section tone="mist" labelledBy="hs-faq-title">
        <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <H2 id="hs-faq-title">Questions high schools ask.</H2>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              Running JK to Grade 8 as well? <A href="/for/private-schools">See what works today</A>.
            </p>
          </div>
          <Faq items={FAQ} />
        </Container>
      </Section>
    </>
  )
}

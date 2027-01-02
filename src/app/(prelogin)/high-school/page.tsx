import type { Metadata } from 'next'
import { Check, Minus } from 'lucide-react'
import { A } from '@/components/marketing/article/prose'
import Faq, { type FaqItem } from '@/components/marketing/Faq'
import HighSchoolForm from '@/components/marketing/HighSchoolForm'
import JsonLd from '@/components/marketing/JsonLd'
import StartLink from '@/components/marketing/StartLink'
import { Tray } from '@/components/marketing/frames'
import { Accent, Container, H1, H2, Lead, Pill, Section } from '@/components/marketing/ui'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'

// What a high school gets today. Only what is built (the web's CLAUDE.md, "High
// school, Grades 9 to 12"), with what isn't there said beside it.

export const metadata: Metadata = pageMetadata({
  title: 'High School Software for Ontario Private Schools',
  description: 'Grades 9 to 12 in SchoolMule: Ontario course codes, locked marks, credits toward the diploma, secondary report cards and transcripts. Free for 30 days.',
  path: '/high-school',
})

const COVERS = [
  'Courses by Ministry course code, or codes of your own',
  'Semesters, full-year courses, or both in one school',
  'Marks that are locked once they’re reported. A later change needs a reason, and the old mark is kept',
  'Credits, and each student’s progress toward the diploma',
  'Ontario’s secondary report card layout, or a plainer one you can change',
  'Ontario Student Transcripts, printed onto the Ministry’s form',
]

const NOT_THERE = ['Reporting to OnSIS', 'A GPA', 'A timetable for each student', 'French transcripts']

const FAQ: FaqItem[] = [
  {
    q: 'We can’t grant credits yet. Can we still use it?',
    a: 'Yes. Your courses have marks and report cards, and no credits or transcripts. Once the Ministry lets your school grant credits, we add the date and your courses count from then on.',
  },
  {
    q: 'We have JK to Grade 12. Is it one system?',
    a: 'Yes. JK to Grade 8 stays as it is, with its own terms and report cards, and high school can run on semesters beside it.',
  },
  {
    q: 'What does it cost?',
    a: 'The same as for any school. The price goes by how many students you have, and high school isn’t extra.',
  },
  {
    q: 'Can we bring in credits our students already have?',
    a: 'Yes. The office adds earlier courses to a student’s record, and they count toward the diploma.',
  },
  {
    q: 'What do parents see?',
    a: 'Marks, attendance and progress toward the diploma. Final marks show once the report card has been sent, unless you choose otherwise.',
  },
]

export default function HighSchoolPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'High schools', path: '/high-school' }])} />
      <section aria-labelledby="hs-title" className="bg-gradient-to-b from-mist via-white to-white pb-20 pt-28 sm:pb-24 sm:pt-36 lg:pt-40">
        <Container className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
          <div className="grid content-start justify-items-start gap-6">
            <Pill>For Ontario private high schools</Pill>
            <H1 id="hs-title" className="text-[2.5rem] sm:text-[3.4rem] lg:text-[3.6rem]">
              Grades 9 to 12, <Accent className="text-brand-ink">credits to transcripts.</Accent>
            </H1>
            <Lead>
              Courses, marks, report cards and the diploma, in the same place as your attendance and messages home. It’s new, so you’d be one of the first high schools to use it.
            </Lead>
            <StartLink from="high_school" />
            <div className="w-full border-t border-hairline pt-6">
              <h2 className="text-xl font-semibold text-ink">What it does</h2>
              <ul className="mt-4 grid gap-3">
                {COVERS.map((c) => (
                  <li key={c} className="flex gap-3 text-lg leading-relaxed text-slate-700">
                    <Check aria-hidden strokeWidth={2.25} className="mt-1.5 size-5 shrink-0 text-brand-ink" />
                    {c}
                  </li>
                ))}
              </ul>
              <h2 className="mt-8 text-xl font-semibold text-ink">What isn’t there</h2>
              <ul className="mt-4 grid gap-2">
                {NOT_THERE.map((n) => (
                  <li key={n} className="flex gap-3 text-lg leading-relaxed text-slate-700">
                    <Minus aria-hidden strokeWidth={2.25} className="mt-1.5 size-5 shrink-0 text-slate-400" />
                    {n}
                  </li>
                ))}
              </ul>
              <p className="mt-6 leading-relaxed text-slate-600">
                Only the Ministry can let a school grant credits, after its own inspection, and no software changes that.
              </p>
            </div>
          </div>
          <Tray>
            <div className="p-6 sm:p-8">
              <h2 className="mb-2 text-2xl font-semibold tracking-[-0.02em] text-ink">Ask us about your high school</h2>
              <p className="mb-6 leading-relaxed text-slate-600">It goes to the person who builds SchoolMule.</p>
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
              Running JK to Grade 8 as well? <A href="/for/private-schools">See what it does for those grades</A>.
            </p>
          </div>
          <Faq items={FAQ} />
        </Container>
      </Section>
    </>
  )
}

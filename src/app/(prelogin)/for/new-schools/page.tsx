import type { Metadata } from 'next'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import { A, DataTable } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import StartSteps from '@/components/marketing/StartSteps'
import { TO } from '@/components/marketing/guides/links'
import { HeroScreen, PriceStrip, Questions, SchoolHero } from '@/components/marketing/school/parts'
import { Accent, ButtonLink, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { pageMetadata } from '@/lib/marketing/seo'

// For a school that hasn't opened yet. Honest about the one they may not need
// yet: a binder is fine for ten students.

const FROM = 'new-schools'
const MANUAL = 'https://files.ontario.ca/edu-private-schools-policy-procedures-manual-2013-en-2021-11-25.pdf'

export const metadata: Metadata = pageMetadata({
  title: 'Software for a New Private School in Ontario',
  description: 'Opening a private school in Ontario? Have attendance, marks, report cards and student files running before the Ministry’s first visit. Free for 30 days.',
  path: '/for/new-schools',
})

// The Ministry's list for the first visit (the manual, pages 16 and 17).
const VISIT: [string, string, string][] = [
  ['A principal in charge', 'A name and a contract', 'Nothing to do with software'],
  ['Control over what is taught', 'Your curriculum, written down', 'Your grades, subjects and timetable, set by you'],
  ['Control over teaching and evaluation', 'Visits to classes, and notes', 'You can open any class and its gradebook'],
  ['One assessment policy', 'A page every teacher follows', 'Categories and weights in every gradebook'],
  ['One way of reporting to parents', 'A report card template', 'The same report card for every class, with your logo'],
  ['One attendance policy', 'A register in each room', 'Daily attendance, all in one place'],
  ['A safe, central place for records', 'A locked cabinet', 'One record for each student, and roles for who can open it'],
]

const FAQ: FaqItem[] = [
  {
    q: 'Can we set it up before we have students?',
    a: 'Yes. Make your school, add your grades and subjects, and put your registration form online. Your 30 free days start the day you make the school, so wait until you are ready to use it.',
  },
  {
    q: 'Is SchoolMule approved by the Ministry?',
    a: 'No, and we found no list of approved software for private schools. The Ministry’s own list for the first visit is about how your school runs and keeps its records. It doesn’t name any system.',
  },
  {
    q: 'Will it file our Notice of Intention or our reports to OnSIS?',
    a: 'No. You file those yourself, in the Ministry’s own system. Our guide to starting a private school explains the first one.',
  },
  {
    q: 'We’re opening with Grade 9. Can we use it?',
    a: 'Yes. Grades 9 to 12 have courses, locked marks, report cards and transcripts. Only the Ministry can let a school grant credits, after its own inspection. Until then your courses have marks and no credits.',
  },
]

export default function NewSchoolsPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="New schools"
        path="/for/new-schools"
        pill="For schools opening in Ontario"
        title={<>Open in September with your <Accent className="text-brand-ink">records ready.</Accent></>}
        lead="Registration, attendance, marks, report cards and student files, running before your first day and before the Ministry’s first visit."
        second={<ButtonLink href={TO.start.href} variant="secondary" className="pl-6 pr-6">How to open a school</ButtonLink>}
      >
        <HeroScreen
          src="/marketing/screens/teacher-attendance.jpg"
          alt="Attendance for a Grade 5 class, with present, late and absent marked"
          url="schoolmule.ca/attendance"
        />
      </SchoolHero>

      <Section labelledBy="new-visit-title" className="pt-10 sm:pt-12 lg:pt-16">
        <Container>
          <div className="grid max-w-3xl gap-5">
            <H2 id="new-visit-title">The seven things the Ministry looks for.</H2>
            <Lead>
              Someone from the Ministry normally visits in a new school’s first 30 days. This is the list in <A href={MANUAL}>its own manual</A>, on paper and in SchoolMule.
            </Lead>
          </div>
          <DataTable
            wide
            caption="What the Ministry looks for on its first visit, on paper and in SchoolMule"
            head={['They look for', 'On paper', 'In SchoolMule']}
            rows={VISIT}
          />
          <p className="mt-5 max-w-3xl text-[0.98rem] leading-relaxed text-slate-600">
            Software doesn’t pass the visit for you. Your policies and your principal do.
          </p>
        </Container>
      </Section>

      <Section tone="mist" labelledBy="new-not-yet-title">
        <Container className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
          <H2 id="new-not-yet-title">You may not need software yet.</H2>
          <div className="grid justify-items-start gap-5">
            <Lead>
              With ten students and one classroom, a binder and a spreadsheet are enough. We made a one-page checklist of the records to keep in them, free to print.
            </Lead>
            <p className="max-w-xl text-lg leading-relaxed text-slate-600">
              It gets hard somewhere around thirty students, or as soon as two teachers each keep their own marks.
            </p>
            <TextLink href={TO.checklist.href}>Open the checklist</TextLink>
          </div>
        </Container>
      </Section>

      <Section labelledBy="new-steps-title">
        <Container className="grid gap-10">
          <div className="grid max-w-3xl gap-5">
            <H2 id="new-steps-title">When you’re ready, it takes an evening.</H2>
            <Lead>You don’t need a call with us first. Add a real class, and you can print a report card the same night.</Lead>
          </div>
          <StartSteps />
        </Container>
      </Section>

      <PriceStrip from={FROM} title="Most new schools pay the smallest price.">
        A school with under 50 students pays the same whether it opens with six or with forty-six. There’s no set-up fee, and your 30 free days start when you make your school.
      </PriceStrip>

      <Section labelledBy="new-guides-title">
        <Container>
          <H2 id="new-guides-title" className="mb-8">Read before you open.</H2>
          <LinkCards links={[TO.start, TO.checklist, TO.reportCards]} />
        </Container>
      </Section>

      <Questions from={FROM} title="Questions new schools ask." items={FAQ} />
    </>
  )
}

import type { Metadata } from 'next'
import { A, DataTable } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import { ScreenFrame } from '@/components/marketing/frames'
import { TO } from '@/components/marketing/guides/links'
import { HeroScreen, PriceStrip, Questions, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { PLANS, formatPrice } from '@/lib/billing'
import { pageMetadata } from '@/lib/marketing/seo'

// Micro-schools and learning pods. Whether one is a private school comes
// first, because the answer changes what they need.

const FROM = 'micro-schools'
const ACT = 'https://www.ontario.ca/laws/statute/90e02'
const SMALL = PLANS[0]

export const metadata: Metadata = pageMetadata({
  title: 'Micro-School Software in Canada, for Under 50 Students',
  description: 'Attendance, marks, report cards and parent messages for a micro-school of 5 to 49 students, at one small price. And how to tell if you are a private school.',
  path: '/for/micro-schools',
})

const perStudent = [8, 12, 20, 30].map((n) => [`${n} students`, formatPrice(Math.round(SMALL.monthlyCents / n)), formatPrice(Math.round(SMALL.annualCents / 12 / n))])

const FAQ: FaqItem[] = [
  {
    q: 'Can one class have students in different grades?',
    a: 'Yes. A class can hold students from more than one grade, and each child’s report card says their own grade.',
  },
  {
    q: 'We have eight students. Is this too much for us?',
    a: 'It might be. With one room and one teacher, a binder and a spreadsheet can do the job, and our checklist says what to keep in them. SchoolMule starts to pay for itself when a second teacher joins, or when report cards take you more than an evening.',
  },
  {
    q: 'We’re a homeschool group, and not a school. Can we use it?',
    a: 'You can, but it is made for schools: daily attendance, report cards and a school office. If your families teach at home and meet once a week, a shared calendar will probably serve you better.',
  },
]

export default function MicroSchoolsPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Micro-schools"
        path="/for/micro-schools"
        pill="For schools with under 50 students"
        title={<>A very small school <Accent className="text-brand-ink">still has report cards.</Accent></>}
        lead="Attendance, marks, report cards and messages home, for the person who is the principal, the teacher and the front desk."
      >
        <HeroScreen
          src="/marketing/screens/teacher-dashboard.jpg"
          alt="A teacher's home page with the day's classes and what needs doing"
          url="schoolmule.ca/dashboard"
        />
      </SchoolHero>

      <Section labelledBy="micro-school-or-not-title" className="pt-10 sm:pt-12 lg:pt-16">
        <Container>
          <div className="grid max-w-3xl gap-5">
            <H2 id="micro-school-or-not-title">First: are you a private school?</H2>
            <Lead>
              We found no separate rules for micro-schools in Ontario. Once you teach <A href={ACT}>five or more children of compulsory school age</A> during school hours, the law calls you a private school.
            </Lead>
          </div>
          <DataTable
            wide
            caption="Whether a micro-school is a private school in Ontario, and what follows"
            head={['You teach', 'So you are probably', 'What to do']}
            rows={[
              ['Five or more children aged six and up', 'A private school', <>Send the Ministry a Notice of Intention by September 1, every year. <A key="a" href={TO.start.href}>How to do it</A></>],
              ['Fewer than five children aged six and up', 'Not a private school under the Act', 'Your families may be homeschooling in the eyes of the law. Ask the Ministry, above all if you’re close to five'],
              ['Mostly children under six', 'Not a private school yet, and possibly child care', 'Ask the Ministry about a child care licence before you open'],
            ]}
          />
          <p className="mt-5 max-w-3xl text-[0.98rem] leading-relaxed text-slate-600">
            This is a summary for Ontario, and not legal advice. Other provinces have their own rules.
          </p>
        </Container>
      </Section>

      <Split
        id="micro-mixed-title"
        tone="mist"
        title="One room, four grades."
        media={
          <ScreenFrame
            src="/marketing/screens/teacher-scores.jpg"
            alt="Entering scores for a class in the gradebook"
            url="schoolmule.ca/classes"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>Put students from different grades in the same class. Each child’s report card still says their own grade.</Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          All their marks go into one gradebook, and the report cards come from it. If you turn on the student portal, you can give an assignment to the whole room or only to the students it’s for.
        </p>
      </Split>

      <PriceStrip from={FROM} title={`${formatPrice(SMALL.monthlyCents)} a month, up to 49 students.`}>
        It’s the same price for eight students as for forty-nine, and every feature is included. Here is what that is for each student.
      </PriceStrip>

      <Section labelledBy="micro-per-student-title" className="pb-0 pt-16 sm:pb-0 sm:pt-20 lg:pb-0 lg:pt-20">
        <Container className="grid items-start gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
          <div className="grid justify-items-start gap-5">
            <H2 id="micro-per-student-title">What it comes to for each student.</H2>
            <Lead>If that’s too much for now, start on paper. The checklist is free, and it will still be here next year.</Lead>
            <TextLink href={TO.checklist.href}>The paper version</TextLink>
          </div>
          <DataTable
            caption="The price for each student, each month"
            head={['', 'Paying by the month', 'Paying by the year']}
            rows={perStudent}
          />
        </Container>
      </Section>

      <Questions from={FROM} title="Questions micro-schools ask." items={FAQ} />
    </>
  )
}

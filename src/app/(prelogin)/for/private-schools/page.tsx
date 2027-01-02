import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import { A, Bullets, DataTable } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import ReportSamples from '@/components/marketing/ReportSamples'
import { ScreenFrame } from '@/components/marketing/frames'
import { TO } from '@/components/marketing/guides/links'
import { HeroScreen, PriceStrip, Questions, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { pageMetadata } from '@/lib/marketing/seo'

// The overview for private schools: what SchoolMule takes over, and which
// schools it isn't for. The pages for one kind of school hang off this one.

const FROM = 'private-schools'

export const metadata: Metadata = pageMetadata({
  title: 'Private School Management Software in Ontario',
  description: 'School management software for small private schools in Ontario, JK to Grade 8: attendance, gradebook, report cards, registration and parent messages.',
  path: '/for/private-schools',
})

const REPLACES: [ReactNode, string, string][] = [
  [<A key="registration" href="/features/registration">Registration</A>, 'PDF forms, printed, signed and typed in again', 'An online form with signatures. An accepted family becomes student records'],
  ['Student files', 'A cabinet and a spreadsheet', 'One record for each student: contacts, guardians, medical notes, classes'],
  ['Attendance', 'Paper sheets sent to the office', 'Taken by the teacher in a few taps, for the day or for each class'],
  [<A key="marks" href="/features/gradebook">Marks</A>, 'A spreadsheet for each teacher', 'A weighted gradebook for every class, all adding up the same way'],
  [<A key="reports" href="/features/report-cards">Report cards</A>, 'Copy and paste, for a weekend', 'A whole class at once, as PDFs with your logo'],
  ['Messages home', 'A group chat and personal phones', 'Private messages and announcements, with who has read them'],
  ['Timetable', 'A whiteboard', 'Built from your rules with no clashes, or placed by hand'],
  ['Staff hours', 'A sheet at the front desk', 'Check-ins, and hours for each pay period'],
]

const KINDS = [
  { href: '/for/new-schools', title: 'New schools', text: 'Opening in September? What you need running on the first day.' },
  { href: '/for/islamic-schools', title: 'Islamic schools', text: 'Quran, Arabic and Islamic Studies beside Math on one report card.' },
  { href: '/for/christian-schools', title: 'Christian schools', text: 'Bible as a subject of its own, and roles for your board and volunteers.' },
  { href: '/for/montessori-schools', title: 'Montessori schools', text: 'The office side, beside the lesson records you already keep.' },
  { href: '/for/micro-schools', title: 'Micro-schools', text: 'Under 30 students, mixed grades, and one small price.' },
  { href: '/high-school', title: 'High schools', text: 'Grades 9 to 12 are coming. Tell us what your school needs.' },
]

const FAQ: FaqItem[] = [
  {
    q: 'Is SchoolMule a student information system?',
    a: 'Yes. It keeps one record for each student, with their contacts, guardians, medical notes and classes, and the attendance, marks and report cards are part of the same record.',
  },
  {
    q: 'Do we have to follow the Ontario curriculum to use it?',
    a: 'No. You name your own subjects and set how each class is marked. Report cards go from JK and SK, which are reported on skills, to Grade 8.',
  },
  {
    q: 'Can we move our lists from what we use now?',
    a: 'Yes. Import your students, staff and parents from a spreadsheet: SchoolMule matches the columns for you, and you can change any of them. Or send us the file and we will bring it in.',
  },
  {
    q: 'Do you have a high school version?',
    a: 'Not yet. Grades 9 to 12 are coming, and there are no credits, course codes or transcripts today. If you have JK to Grade 12, you can start with JK to Grade 8.',
  },
]

export default function PrivateSchoolsPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Private schools"
        path="/for/private-schools"
        pill="For private schools, JK to Grade 8"
        title={<>Private school software, <Accent className="text-brand-ink">made in Ontario.</Accent></>}
        lead="Attendance, marks, report cards, registration and every message home, in one system made for schools with under 300 students."
      >
        <HeroScreen
          src="/marketing/screens/gradebook-class.jpg"
          alt="A Grade 5 Math gradebook with weighted categories and each student's average"
          url="schoolmule.ca/classes/grade-5-math"
        />
      </SchoolHero>

      <Section labelledBy="private-replaces-title" className="pt-10 sm:pt-12 lg:pt-16">
        <Container>
          <div className="grid max-w-3xl gap-5">
            <H2 id="private-replaces-title">What it takes over.</H2>
            <Lead>You may do all of this already, in eight different places.</Lead>
          </div>
          <DataTable
            wide
            caption="What a small school does today, and the same thing in SchoolMule"
            head={['', 'Without a system', 'In SchoolMule']}
            rows={REPLACES}
          />
        </Container>
      </Section>

      <Split id="private-reports-title" tone="mist" title="Report cards, a whole class at once." media={<ReportSamples from={FROM} />}>
        <Lead>
          Teachers keep marks and comments in their gradebook. When the term ends, the office makes the report cards from them, as PDFs with your logo.
        </Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          Kindergarten is reported on skills, with no marks. Grades 1 to 8 have marks, work habits and a comment for each subject. It’s our own report card, laid out for Ontario schools, and not the Ministry’s form.
        </p>
        <TextLink href={TO.reportCards.href}>What Ontario asks of private schools</TextLink>
      </Split>

      <Split
        id="private-parents-title"
        flip
        title="Parents see their own child, and nothing else."
        media={
          <ScreenFrame
            src="/marketing/screens/parent-dashboard.jpg"
            alt="The parent overview with announcements and recently published grades"
            url="schoolmule.ca/parent/dashboard"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>Grades once the teacher publishes them, attendance, report cards, the calendar, and a private way to ask the teacher a question.</Lead>
        <TextLink href="/for/parents">How it works for parents</TextLink>
      </Split>

      <PriceStrip from={FROM} title="One price, by the size of your school.">
        Nothing is priced by the student or the teacher, so a new family doesn’t change your bill until you pass 50 or 150 students.
      </PriceStrip>

      <Section labelledBy="private-fit-title">
        <Container className="grid gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <H2 id="private-fit-title">It suits you if</H2>
            <Bullets>
              <li>you have up to about 300 students, from JK to Grade 8</li>
              <li>teachers keep their marks in different places</li>
              <li>you teach subjects of your own beside the Ontario ones</li>
              <li>you want to set it up yourself and see it before you pay</li>
            </Bullets>
          </div>
          <div>
            <H2>It doesn’t if</H2>
            <Bullets>
              <li>you need credits and transcripts for Grades 9 to 12 today</li>
              <li>you want to send invoices and collect tuition in the same system (SchoolMule shows tuition from QuickBooks Online)</li>
              <li>you need text messages, or screens in French</li>
            </Bullets>
            <p className="mt-5 text-lg text-slate-700">Then look at <A href="/compare">the other systems we’ve compared</A>.</p>
          </div>
        </Container>
      </Section>

      <Section tone="mist" labelledBy="private-kinds-title">
        <Container>
          <H2 id="private-kinds-title" className="mb-8">Your kind of school.</H2>
          <LinkCards links={KINDS} />
        </Container>
      </Section>

      <Questions from={FROM} title="Questions private schools ask." items={FAQ} />
    </>
  )
}

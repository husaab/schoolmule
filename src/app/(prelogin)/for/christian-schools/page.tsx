import type { Metadata } from 'next'
import { A } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import { ScreenFrame } from '@/components/marketing/frames'
import { HeroScreen, Points, PriceStrip, Questions, ReportPage, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { pageMetadata } from '@/lib/marketing/seo'

// Claims only what the product does: no donations, no tuition invoices.

const FROM = 'christian-schools'

export const metadata: Metadata = pageMetadata({
  title: 'Christian School Management Software in Ontario',
  description: 'Bible beside Math on one report card, attendance, registration and messages home, for small Christian schools in Ontario, JK to Grade 8. Free for 30 days.',
  path: '/for/christian-schools',
})

const FAQ: FaqItem[] = [
  {
    q: 'Can Bible be graded differently from Math?',
    a: 'Yes. Each class has its own gradebook, with its own categories and weights, so Bible can count memory work and reflections while Math counts tests.',
  },
  {
    q: 'Can it track donations or send tuition receipts?',
    a: 'No. SchoolMule shows what each family owes and has paid, read from QuickBooks Online. Donations, invoices and receipts stay in your accounting.',
  },
  {
    q: 'Can our church office and our school office have different access?',
    a: 'Yes. You make a role for each group and choose what it can see and do. Someone who looks after the calendar doesn’t need to see marks.',
  },
]

const ROLES = [
  { title: 'The office', text: 'Registrations, attendance, report cards and announcements, without the settings only a principal should change.' },
  { title: 'Board members', text: 'A role with the few things a board looks at. Everything else stays closed to them.' },
  { title: 'Volunteers', text: 'Give them only what their job needs, and archive the account when the year ends. The history stays.' },
]

export default function ChristianSchoolsPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Christian schools"
        path="/for/christian-schools"
        pill="For Christian schools in Ontario"
        title={<>Bible and Math, <Accent className="text-brand-ink">on the same report card.</Accent></>}
        lead="Your own subjects beside Ontario’s, registration without paper, and one calm place for messages home. For small Christian schools, JK to Grade 8."
      >
        <HeroScreen
          src="/marketing/screens/admin-calendar.jpg"
          alt="A school calendar with closures, PA days and events"
          url="schoolmule.ca/admin-panel/calendar"
        />
      </SchoolHero>

      <Split
        id="christian-report-title"
        title="Bible is a subject, with its own marks and its own comment."
        media={
          <ReportPage
            src="/marketing/reports/report-card-bible-p2.jpg"
            alt="A page of a Grade 4 report card with Bible, Math and Language Arts, each with a mark, work habits and a teacher's comment"
            caption="A Grade 4 report card."
          />
        }
      >
        <Lead>
          Name your subjects the way your school does. Bible, chapel or character can each be a class, marked by the teacher who teaches it, and printed beside Language Arts.
        </Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          Teachers write a comment for each subject, and the office makes the whole class’s report cards at once, with your school’s logo.
        </p>
      </Split>

      <Section tone="mist" labelledBy="christian-roles-title">
        <Container>
          <div className="mb-12 grid max-w-3xl gap-5">
            <H2 id="christian-roles-title">Many people help. Each sees their own part.</H2>
            <Lead>Small Christian schools run on a few staff, a board and a lot of volunteers. Make a role for each of them.</Lead>
          </div>
          <Points items={ROLES} three />
        </Container>
      </Section>

      <Split
        id="christian-families-title"
        flip
        title="Chapel moved to Thursday? Tell everyone once."
        media={
          <ScreenFrame
            src="/marketing/screens/parent-dashboard.jpg"
            alt="The parent overview with school announcements at the top"
            url="schoolmule.ca/parent/dashboard"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>
          Announce to a class, a grade or the whole school. You see who has read it, and you can ask families to confirm with “Got it”.
        </Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          Chapel, concerts and closures go on one school calendar that families can open any time.
        </p>
        <TextLink href="/for/parents">What parents see</TextLink>
      </Split>

      <PriceStrip from={FROM} title="A price a small school can plan for.">
        One price for the whole school, every feature included. Need donations and tuition invoices in the same system? SchoolMule doesn’t do those, so look at <A href="/compare">other systems</A> first.
      </PriceStrip>

      <Questions from={FROM} title="Questions Christian schools ask." items={FAQ} />
    </>
  )
}

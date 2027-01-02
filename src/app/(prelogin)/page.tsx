import type { Metadata } from 'next'
import Link from 'next/link'
import HeroDemoVideo from '@/components/landing/HeroDemoVideo'
import { A } from '@/components/marketing/article/prose'
import CtaBand from '@/components/marketing/CtaBand'
import DemoLink from '@/components/marketing/DemoLink'
import Faq, { type FaqItem } from '@/components/marketing/Faq'
import FeatureRows from '@/components/marketing/FeatureRows'
import { OPERATIONS } from '@/lib/marketing/features'
import FounderNote from '@/components/marketing/FounderNote'
import JsonLd from '@/components/marketing/JsonLd'
import PricingPlans from '@/components/marketing/PricingPlans'
import QuizStory from '@/components/marketing/QuizStory'
import ReportSamples from '@/components/marketing/ReportSamples'
import StartLink from '@/components/marketing/StartLink'
import StartSteps from '@/components/marketing/StartSteps'
import StoreBadges from '@/components/marketing/StoreBadges'
import ViewTabs from '@/components/marketing/ViewTabs'
import WatchFilmButton from '@/components/marketing/film/WatchFilmButton'
import { PhoneFrame, SampleData, Tray } from '@/components/marketing/frames'
import { Accent, Container, H1, H2, Lead, Pill, Section, TextLink } from '@/components/marketing/ui'
import { PRICE_ANSWER, PRICING_PATH, pricedSoftwareSchema } from '@/lib/marketing/pricing'
import { filmSchema, pageMetadata, websiteSchema } from '@/lib/marketing/seo'
import { SCHOOL_LINKS, USAGE_CLAIM } from '@/lib/marketing/site'

// The homepage. Every section, and why it's here, is in
// docs/research/landing-revamp/plan.md §3.1.

export const metadata: Metadata = pageMetadata({
  title: 'School Software for Ontario Private Schools | SchoolMule',
  description:
    'Attendance, grades, report cards and parent messages for small private schools in Ontario, JK to Grade 8. Set up your school yourself, free for 30 days.',
  path: '/',
})

const FAQ: FaqItem[] = [
  {
    q: 'What does SchoolMule cost?',
    a: PRICE_ANSWER,
  },
  {
    q: 'Do parents need to download an app?',
    a: 'No. Families get an email when something new is published, and the link in it signs them in with one tap. SchoolMule works in any browser, on a phone or a computer, and families who’d like an app can sign in to the SchoolMule app with the same account.',
  },
  {
    q: 'Which grades does it cover?',
    a: 'JK to Grade 8. Grades 9 to 12 are coming: there are no credits, course codes or transcripts yet.',
  },
  {
    q: 'Can it make our report card?',
    a: 'SchoolMule makes report cards for Grades 1 to 8 and skill-based report cards for JK and SK, as PDFs with your school’s logo. If your school uses its own format, bring it to the demo call.',
  },
  {
    q: 'Can you bring in our current records?',
    a: 'Yes. Import your students, parents and staff from a spreadsheet, and SchoolMule matches the columns for you. Or send us your lists in whatever form you keep them, and we’ll bring them in.',
  },
  {
    q: 'Will our teachers manage it?',
    a: 'Teachers start with two things: attendance, and a gradebook that works like a simple spreadsheet and saves as they type. Admins can open any teacher’s view, read-only, to help.',
  },
  {
    q: 'Does it work with Google Classroom?',
    a: 'Schools that use Google Classroom can keep it for classwork and use SchoolMule for attendance, grades, report cards and families. SchoolMule also has its own classwork and quizzes when you want them, and staff and students can sign in with Google.',
  },
  {
    q: 'Who can see our school’s information?',
    a: 'Only people at your school, and only what their role allows. Parents see only their own children, and only grades you have published. Every request is checked on our server.',
  },
  {
    q: 'Where is our data stored?',
    a: 'Securely, on Amazon Web Services (AWS) cloud servers. Your school’s information is encrypted on the way to SchoolMule and where it is stored.',
  },
]

const STACK = [
  { name: 'Registration form', kind: 'Forms', tint: 'bg-violet-700' },
  { name: 'Grades_FINAL_v3.xlsx', kind: 'XLS', tint: 'bg-emerald-700' },
  { name: 'Report card template.docx', kind: 'DOC', tint: 'bg-blue-700' },
  { name: 'Grade 5 parents', kind: 'Chat', tint: 'bg-green-700' },
  { name: 'Attendance binder', kind: 'Paper', tint: 'bg-amber-700' },
  { name: 'Inbox, 214 unread', kind: 'Mail', tint: 'bg-rose-700' },
]

const RECORD = [
  ['Math, Quiz 3', '19 / 20'],
  ['Attendance this term', '34 of 35 days'],
  ['Messages with family', '1 open, about Quiz 3'],
  ['Report cards', 'Term 1 PDF'],
  ['Guardians', 'Amal and Karim Haddad'],
]

const FIT = [
  { title: 'Faith studies on the report card', text: 'Quran, Arabic and Islamic Studies sit beside Math and Science, graded the same way.' },
  { title: 'JK and SK on skills', text: 'Kindergarten report cards rate skills, not percentages, with a comment for each area.' },
  { title: 'Ontario holidays in staff pay', text: 'Statutory holidays are counted in staff hours automatically.' },
  { title: 'Photos off until you say so', text: 'Student photos stay hidden until your school turns them on.' },
]

export default function HomePage() {
  return (
    <>
      <JsonLd data={[websiteSchema, pricedSoftwareSchema, filmSchema('/')]} />

      {/* Hero */}
      <section aria-labelledby="hero-title" className="relative overflow-hidden bg-gradient-to-b from-mist via-white to-white pt-28 sm:pt-36 lg:pt-40">
        <Container>
          <div className="grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-16">
          <div className="grid max-w-[46rem] justify-items-start gap-6">
            <div className="mk-rise mk-rise-1">
              <Pill>For Ontario private schools, JK to Grade 8</Pill>
            </div>
            <H1 id="hero-title" className="mk-lift">
              Your whole school, <Accent className="text-brand-ink sm:block">in one place.</Accent>
            </H1>
            <Lead className="mk-rise mk-rise-2">
              School management software for small private schools in Ontario: attendance, grades, report cards and parent messages, with a view for everyone in your school.
            </Lead>
            <div className="mk-rise mk-rise-3 flex w-full flex-wrap gap-3 max-sm:[&>*]:w-full">
              <StartLink from="hero">Start your school free</StartLink>
              <DemoLink from="hero" variant="secondary" />
            </div>
            <div className="mk-rise mk-rise-3 grid justify-items-start gap-2 text-[0.95rem] text-slate-600">
              <p>Free for 30 days. No card needed. {USAGE_CLAIM}.</p>
              <WatchFilmButton from="hero-button" variant="link" />
            </div>
            {/* The app, for people whose school already uses SchoolMule. Not
                animated in like the rest: Apple's rules forbid animating its badge. */}
            <div className="mt-1 grid w-full gap-3 border-t border-hairline pt-6 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6">
              <p className="font-semibold text-ink">Already at a SchoolMule school? Get the app.</p>
              <StoreBadges from="hero" />
            </div>
          </div>
          <div className="mk-rise mk-rise-3 grid max-w-[46rem] justify-items-start gap-2.5 rounded-3xl bg-white p-6 ring-1 ring-hairline">
            <p className="text-[1.05rem] font-semibold leading-snug text-ink">Does your school already use SchoolMule?</p>
            <p className="text-[0.95rem] leading-normal text-slate-600">
              Parents, teachers and students create their account on their school’s page.
            </p>
            <TextLink href="/signup" className="min-h-11 text-[0.95rem]">
              Find your school
            </TextLink>
          </div>
          </div>
          <StartSteps className="mt-12 sm:mt-14" />
          <div className="mt-12 sm:mt-16">
            <Tray>
              <HeroDemoVideo />
            </Tray>
            <SampleData className="mt-3" />
          </div>
        </Container>
      </section>

      {/* Four views */}
      <Section labelledBy="views-title">
        <Container>
          <div className="mb-10 grid max-w-3xl gap-4">
            <H2 id="views-title">Four views. One set of records.</H2>
            <Lead>Everyone works from the same records, so the grade a teacher enters is the grade a parent sees at home.</Lead>
          </div>
          <ViewTabs />
          <p className="mt-10 text-slate-600">
            Your school already uses SchoolMule?{' '}
            <Link href="/login" className="font-semibold text-brand-ink underline-offset-4 hover:underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link href="/signup" className="font-semibold text-brand-ink underline-offset-4 hover:underline">
              sign up
            </Link>
            .
          </p>
        </Container>
      </Section>

      {/* Scattered to settled */}
      <Section tone="mist" labelledBy="settled-title">
        <Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="grid gap-6">
            <H2 id="settled-title">From scattered to settled.</H2>
            <Lead>
              Most small schools run on forms, spreadsheets, email and group chats. SchoolMule puts it all on one record for each student.
            </Lead>
            <ul className="flex flex-wrap gap-2.5" aria-label="What many schools use today">
              {STACK.map((s, i) => (
                <li
                  key={s.name}
                  className={`inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[0.92rem] text-slate-700 shadow-[0_8px_20px_-14px_rgba(11,19,36,0.35)] ring-1 ring-ink/[0.06] ${
                    i % 2 ? 'sm:rotate-[1.2deg]' : 'sm:-rotate-[1.4deg]'
                  }`}
                >
                  <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white ${s.tint}`}>{s.kind}</span>
                  {s.name}
                </li>
              ))}
            </ul>
          </div>
          <figure className="rounded-[1.375rem] bg-ink/[0.035] p-1.5 ring-1 ring-ink/[0.06]">
            <div className="grid gap-5 rounded-[1rem] bg-white p-6 shadow-[0_28px_56px_-28px_rgba(11,59,82,0.38)] sm:p-7">
              <div className="flex items-center gap-4">
                <span aria-hidden className="grid size-12 place-items-center rounded-full bg-amber-100 font-semibold text-parents-ink">
                  AH
                </span>
                <div>
                  <p className="text-lg font-semibold text-ink">Adam Haddad</p>
                  <p className="text-sm text-slate-600">Grade 5, homeroom Ms. Saleh</p>
                </div>
              </div>
              <dl className="grid gap-2">
                {RECORD.map(([k, v]) => (
                  <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded-xl bg-mist px-4 py-3">
                    <dt className="text-slate-600">{k}</dt>
                    <dd className="font-semibold tabular-nums text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <figcaption className="px-2 pb-1 pt-3 text-xs text-slate-600">One student’s record, from the demo school</figcaption>
          </figure>
        </Container>
      </Section>

      {/* Follow one quiz */}
      <Section labelledBy="story-title">
        <Container>
          <div className="mb-12 grid max-w-3xl gap-4">
            <H2 id="story-title">Follow one quiz through the school.</H2>
            <Lead>One grade, from the teacher’s gradebook to a student, a parent, and back as a question.</Lead>
          </div>
          <QuizStory />
        </Container>
      </Section>

      {/* Parents */}
      <Section labelledBy="parents-title" className="bg-gradient-to-b from-white to-[#fff6ea]">
        <Container className="grid items-center gap-14 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="grid gap-7">
            <div className="grid gap-4">
              <p className="font-semibold text-parents-ink">For families</p>
              <H2 id="parents-title">Parents actually use it.</H2>
            </div>
            <dl className="grid gap-6 sm:grid-cols-2">
              {[
                ['No app needed', 'Families get an email when something is new, and sign in from it with one tap.'],
                ['Only their own child', 'And only the grades you’ve chosen to publish.'],
                ['The week, in a few lines', 'A short summary of how their child is doing, written by AI and labelled that way.'],
                ['Questions don’t get lost', 'If a parent’s message goes unanswered, SchoolMule can remind the teacher.'],
              ].map(([t, d]) => (
                <div key={t} className="grid gap-1.5 border-t border-parents/30 pt-4">
                  <dt className="font-semibold text-ink">{t}</dt>
                  <dd className="leading-relaxed text-slate-600">{d}</dd>
                </div>
              ))}
            </dl>
            <TextLink href="/for/parents">How it works for parents</TextLink>
          </div>
          <div className="justify-self-center">
            <PhoneFrame
              src="/marketing/screens/parent-phone.jpg"
              alt="The parent overview on a phone: Amal Haddad’s children, the weekly summary and recent grades"
            />
          </div>
        </Container>
      </Section>

      {/* Report cards */}
      <Section labelledBy="reports-title">
        <Container className="grid items-center gap-14 lg:grid-cols-2">
          <div className="grid gap-6 lg:order-2">
            <H2 id="reports-title">Report cards without the late nights.</H2>
            <Lead>
              Teachers write comments in the gradebook, with a first draft from AI if they want one. Then you make a whole class’s report cards at once, as PDFs with your logo.
            </Lead>
            <p className="max-w-xl leading-relaxed text-slate-600">
              Report cards for Grades 1 to 8, skill-based report cards for JK and SK, and progress reports in the middle of the term.
            </p>
            <TextLink href="/features/report-cards">How report cards are made</TextLink>
          </div>
          <div className="lg:order-1">
            <ReportSamples from="home" />
          </div>
        </Container>
      </Section>

      {/* Office */}
      <Section tone="mist" labelledBy="office-title">
        <Container>
          <div className="mb-10 grid max-w-3xl gap-4">
            <H2 id="office-title">Everything else your office runs on.</H2>
            <Lead>Open any of them for a closer look.</Lead>
          </div>
          <FeatureRows features={OPERATIONS} />
          <p className="mt-8 max-w-3xl leading-relaxed text-slate-600">
            Also: <A href="/features/registration">online forms and registration</A>, tuition read from QuickBooks Online, analytics with a list of students to check in on, and a guided start to each new school year.
          </p>
          <TextLink href="/for/school-leaders" className="mt-5">
            How it works for school leaders
          </TextLink>
        </Container>
      </Section>

      {/* Fit */}
      <Section labelledBy="fit-title">
        <Container>
          <H2 id="fit-title" className="mb-12 max-w-3xl">
            Built for schools like yours.
          </H2>
          <dl className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {FIT.map((f) => (
              <div key={f.title} className="grid content-start gap-2 border-t-2 border-brand pt-5">
                <dt className="text-lg font-semibold leading-snug text-ink">{f.title}</dt>
                <dd className="leading-relaxed text-slate-600">{f.text}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-12 flex flex-wrap gap-x-8 gap-y-3" aria-label="SchoolMule for your kind of school">
            {SCHOOL_LINKS.map((l) => (
              <li key={l.href}>
                <TextLink href={l.href}>{l.label}</TextLink>
              </li>
            ))}
          </ul>
        </Container>
      </Section>

      {/* Founder */}
      <Section tone="mist" labelledBy="founder-title">
        <Container className="grid max-w-4xl gap-10">
          <h2 id="founder-title" className="sr-only">
            Who builds SchoolMule
          </h2>
          <FounderNote />
          <p className="text-slate-600">{USAGE_CLAIM}.</p>
        </Container>
      </Section>

      {/* Switching */}
      <Section labelledBy="switch-title">
        <Container>
          <div className="mb-12 grid max-w-3xl gap-4">
            <H2 id="switch-title">How switching works.</H2>
            <Lead>Start tonight by yourself, or send us your lists and we’ll do it with you. It’s free for 30 days either way.</Lead>
          </div>
          <ol className="grid gap-10 md:grid-cols-3">
            {[
              ['Bring your lists', 'Import your students, parents and staff from a spreadsheet. Or send us what you have, in whatever form you keep it, and we bring it in.'],
              ['Set up your year', 'Terms, subjects, classes and your logo, with a list of steps to follow. Stuck on one? Write to us and we’ll help.'],
              ['Your school starts', 'Teachers begin with attendance and grades. Families get an email invitation.'],
            ].map(([t, d], i) => (
              <li key={t} className="grid content-start gap-3">
                <span aria-hidden className="grid size-10 place-items-center rounded-full bg-ink text-sm font-semibold text-white tabular-nums">
                  {i + 1}
                </span>
                <h3 className="text-xl font-semibold text-ink">{t}</h3>
                <p className="leading-relaxed text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      {/* Pricing */}
      <Section tone="mist" labelledBy="price-title">
        <Container>
          <div className="mb-10 grid max-w-3xl gap-4">
            <H2 id="price-title">One price for the whole school.</H2>
            <Lead>By how many students you have. Parents, teachers and office staff don’t count.</Lead>
          </div>
          <PricingPlans from="home" />
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
            <TextLink href={PRICING_PATH}>What happens after 30 days, and other questions about paying</TextLink>
            <TextLink href="/compare">How we compare</TextLink>
          </div>
        </Container>
      </Section>

      {/* FAQ */}
      <Section labelledBy="faq-title">
        <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="grid content-start gap-4">
            <H2 id="faq-title">Questions principals ask.</H2>
            <p className="text-slate-600">
              Something else? <Link href="/contact" className="font-semibold text-brand-ink underline-offset-4 hover:underline">Ask us</Link>.
            </p>
          </div>
          <Faq items={FAQ} />
        </Container>
      </Section>

      <CtaBand from="home" />
    </>
  )
}

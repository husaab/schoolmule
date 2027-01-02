import type { Metadata } from 'next'
import { A } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import WatchFilmButton from '@/components/marketing/film/WatchFilmButton'
import { ScreenFrame } from '@/components/marketing/frames'
import { HeroScreen, Points, PriceStrip, Questions, ReportPage, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { pageMetadata } from '@/lib/marketing/seo'

// The first page for one kind of school. Specific to how Ontario Islamic
// schools run (see docs/research/landing-revamp/notes/dossier-synthesis.md),
// and claiming only what the product does: no Hifz tracker, no Arabic interface.

const FROM = 'islamic'

export const metadata: Metadata = pageMetadata({
  title: 'Islamic School Management Software in Ontario',
  description:
    'Quran, Arabic and Islamic Studies beside Math on one report card. Attendance, registration and messages for Ontario Islamic schools. Free for 30 days.',
  path: '/for/islamic-schools',
})

const FAQ: FaqItem[] = [
  {
    q: 'Can we grade Quran and Islamic Studies?',
    a: 'Yes. Quran, Arabic and Islamic Studies can be classes like any other, with their own gradebooks, teacher comments and a line on the report card. SchoolMule does not have a separate Hifz tracker.',
  },
  {
    q: 'Is SchoolMule available in Arabic?',
    a: 'Arabic can be taught and graded like any subject. SchoolMule’s own screens are in English.',
  },
  {
    q: 'Our school is run by a board. Can board members have access?',
    a: 'Yes. Give each person a role with only what they need to see, and open SchoolMule as any teacher or parent sees it, read-only, when you need to check something.',
  },
  {
    q: 'Can we keep student photos private?',
    a: 'Student photos stay hidden everywhere until your school turns them on.',
  },
  {
    q: 'Does it work for a weekend or after-school program?',
    a: 'Partly. Classes, attendance, marks and messages work for any program. The rest is made for full-time schools: report cards follow school terms, and prices go by the number of students, with no lower price for a program that meets once a week.',
  },
]

const POINTS = [
  {
    title: 'Registration without the pile of forms',
    text: 'Put your registration form online with a public link, track each submission, and turn an accepted family into student records in one step.',
  },
  {
    title: 'Families in one place, not a group chat',
    text: 'Announce to a class, a grade or the whole school, see who has read it, and ask families to confirm with “Got it”. Private questions go to the teacher, not the group.',
  },
  {
    title: 'Photos only when you say so',
    text: 'Student photos stay hidden until your school turns them on.',
  },
  {
    title: 'JK and SK on skills',
    text: 'Kindergarten report cards rate skills, not percentages, with a comment for each area.',
  },
]

export default function IslamicSchoolsPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Islamic schools"
        path="/for/islamic-schools"
        pill="For Islamic schools in Ontario"
        title={<>Ontario subjects and Islamic studies, <Accent className="text-brand-ink">in one system.</Accent></>}
        lead="Quran, Arabic and Islamic Studies graded beside Math and Science, kindergarten reported on skills, and families kept informed in one place."
        second={<WatchFilmButton from="islamic-hero" />}
      >
        <HeroScreen
          src="/marketing/screens/student-home.jpg"
          alt="A Grade 5 student's home page listing Arabic, Islamic Studies, French and Ontario subjects"
          url="schoolmule.ca/student"
        />
      </SchoolHero>

      <Split
        id="isl-reports-title"
        title="Every subject on one report card."
        media={
          <ReportPage
            src="/marketing/reports/report-card-quran-p2.jpg"
            alt="A page of a Grade 5 report card with Quran and Math, each with a mark, work habits and a teacher's comment"
            caption="A Grade 5 report card."
          />
        }
      >
        <Lead>
          Quran, Arabic and Islamic Studies are classes like any other: a weighted gradebook, teacher comments, and a line on the same report card as Language Arts and Math.
        </Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          Report cards print as PDFs with your school’s logo, for a whole class at once. Private schools in Ontario can use their own report card, and we wrote <A href="/guides/ontario-private-school-report-cards">a guide to choosing one</A>.
        </p>
      </Split>

      <Section tone="mist" labelledBy="isl-points-title">
        <Container>
          <H2 id="isl-points-title" className="mb-12 max-w-3xl">
            Made for how your school runs.
          </H2>
          <Points items={POINTS} />
        </Container>
      </Section>

      <Split
        id="isl-parents-title"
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
        <Lead>
          Grades once you publish them, attendance, announcements and the school calendar, on any phone, with no app needed.
        </Lead>
        <TextLink href="/for/parents">How it works for parents</TextLink>
      </Split>

      <PriceStrip from={FROM} title="One price for the whole school.">
        Parents, teachers and board members don’t count, and every feature is in every plan. Paying by the year gives you two months free.
      </PriceStrip>

      <Questions from={FROM} title="Questions Islamic schools ask." items={FAQ} />
    </>
  )
}

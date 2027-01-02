import type { Metadata } from 'next'
import { A, DataTable } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import { HeroScreen, Points, PriceStrip, Questions, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { pageMetadata } from '@/lib/marketing/seo'
import { PRICES_CHECKED, PUBLISHED_PRICES } from '@/lib/marketing/softwarePrices'
import { longDate } from '@/lib/marketing/site'
import Image from 'next/image'

// The office side of a Montessori school. SchoolMule has no lesson or
// observation records, and this page sends people who need them to the two
// products that do.

const FROM = 'montessori-schools'

export const metadata: Metadata = pageMetadata({
  title: 'Montessori School Software for the Office, in Ontario',
  description: 'Registration, attendance, messages and reports for Ontario Montessori schools with an elementary program. Use it beside the lesson records you already keep.',
  path: '/for/montessori-schools',
})

const price = (key: string) => PUBLISHED_PRICES.find((p) => p.key === key)!
const classroom = price('transparent-classroom')
const compass = price('montessori-compass')

const FAQ: FaqItem[] = [
  {
    q: 'Does SchoolMule track lessons, presentations or work cycles?',
    a: 'No. It has no lesson plans, observation records or scope and sequence. Transparent Classroom and Montessori Compass are made for that, and SchoolMule can sit beside either one.',
  },
  {
    q: 'Can we report without marks in elementary?',
    a: 'Not fully today. JK and SK reports rate skills with no marks. The report card for Grades 1 to 8 has marks, work habits and comments. If you report without marks in those grades, keep your own report for now.',
  },
  {
    q: 'Can a class have three ages in it?',
    a: 'Yes. A class can hold students from more than one grade, so a Grade 1 to 3 room is one class.',
  },
  {
    q: 'We also have toddlers and a Casa program. Does it cover them?',
    a: 'SchoolMule starts at JK. It has nothing for younger children, such as naps, meals or child care attendance.',
  },
]

const OFFICE = [
  { title: 'Registration', text: 'Your form online, signed on a phone. An accepted family becomes student records, with nothing typed twice.' },
  { title: 'Attendance', text: 'The day’s attendance in a few taps, in one place the office can see.' },
  { title: 'Messages and news', text: 'Private questions go to the guide. News goes to a room or the whole school, and you see who has read it.' },
  { title: 'Staff hours', text: 'Guides and assistants check in, and you see their hours for each pay period.' },
]

export default function MontessoriSchoolsPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Montessori schools"
        path="/for/montessori-schools"
        pill="For Montessori schools with an elementary program"
        title={<>Keep your lesson records. <Accent className="text-brand-ink">Fix the office.</Accent></>}
        lead="Registration, attendance, family messages and staff hours in one place, so guides can stay in the room and not in the inbox."
      >
        <HeroScreen
          src="/marketing/screens/admin-approvals.jpg"
          alt="Families and staff waiting to be approved by the school office"
          url="schoolmule.ca/admin-panel/approvals"
        />
      </SchoolHero>

      <Section labelledBy="montessori-office-title" className="pt-10 sm:pt-12 lg:pt-16">
        <Container>
          <H2 id="montessori-office-title" className="mb-12 max-w-3xl">What it does for the office.</H2>
          <Points items={OFFICE} />
        </Container>
      </Section>

      <Section tone="mist" labelledBy="montessori-honest-title">
        <Container>
          <div className="grid max-w-3xl gap-5">
            <H2 id="montessori-honest-title">What SchoolMule doesn’t do.</H2>
            <Lead>
              It has no lesson or observation records. If that’s what you’re looking for, one of these two is the better place to start. Both are made for Montessori classrooms, and both publish their prices.
            </Lead>
          </div>
          <DataTable
            wide
            caption="Montessori record keeping, and the school office"
            head={['', 'Made for', 'Published price']}
            rows={[
              [<A key="tc" href={classroom.href}>Transparent Classroom</A>, 'Lesson records and planning', classroom.published],
              [<A key="mc" href={compass.href}>Montessori Compass</A>, 'Lesson records and planning', compass.published],
              ['SchoolMule', 'The office, families and report cards, JK to Grade 12', <A key="sm" href="/pricing">By the size of the school</A>],
            ]}
          />
          <p className="mt-4 text-[0.95rem] text-slate-600">Their prices were read on their own pages on {longDate(PRICES_CHECKED)}.</p>
        </Container>
      </Section>

      <Split
        id="montessori-skills-title"
        title="JK and SK are reported on skills, with no marks."
        media={
          <figure className="mx-auto w-full max-w-[30rem]">
            <div className="aspect-[1700/1900] overflow-hidden rounded-lg bg-white shadow-[0_30px_60px_-28px_rgba(11,19,36,0.5)] ring-1 ring-ink/[0.07]">
              <Image
                src="/marketing/reports/kindergarten-report.jpg"
                alt="A Senior Kindergarten report card that rates math skills from Exemplary to Needs Improvement, with comments"
                width={1700}
                height={2402}
                quality={60}
                sizes="(min-width: 640px) 480px, 92vw"
                className="block h-auto w-full"
              />
            </div>
            <figcaption className="mt-5 text-xs text-slate-600">A Senior Kindergarten report. Demo school with sample data.</figcaption>
          </figure>
        }
      >
        <Lead>You write the list of skills, so it can use the words your guides use. Each area has its own comment.</Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          From Grade 1, the report card has marks, work habits and comments. That suits a school whose families want something close to the Ontario report card. It won’t suit a school that reports without marks all the way up.
        </p>
        <TextLink href="/guides/ontario-private-school-report-cards">What Ontario asks for</TextLink>
      </Split>

      <PriceStrip from={FROM} title="One price for the whole school.">
        Every room, guide and family is included. If you already pay for lesson records by the child, SchoolMule doesn’t add a second charge for each one.
      </PriceStrip>

      <Questions from={FROM} title="Questions Montessori schools ask." items={FAQ} />
    </>
  )
}

import type { Metadata } from 'next'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import { A, Bullets, DataTable } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import { ScreenFrame } from '@/components/marketing/frames'
import { TO } from '@/components/marketing/guides/links'
import ReportSamples from '@/components/marketing/ReportSamples'
import { HeroScreen, Points, PriceStrip, Questions, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { pageMetadata } from '@/lib/marketing/seo'

// Report cards, for a school looking for software to make them. Says early
// that it isn't the Ministry's form: that is the first thing an Ontario
// principal needs to know. What prints for each grade is the app's own
// starting point (src/reportkit/format.ts DEFAULT_MARK_RULES).

const FROM = 'report-cards'
const MANUAL = 'https://files.ontario.ca/edu-private-schools-policy-procedures-manual-2013-en-2021-11-25.pdf'
const ASSESSMENT = 'https://www.ontario.ca/page/student-assessment-evaluations-and-report-cards'
const FORMS = 'https://www.ontario.ca/page/elementary-and-secondary-report-card-templates'

export const metadata: Metadata = pageMetadata({
  title: 'Report Card Software for Ontario Private Schools',
  description: 'Make a whole class’s report cards at once from your teachers’ marks and comments, with your school’s logo and design. JK to Grade 8. Free for 30 days.',
  path: '/features/report-cards',
})

const BY_GRADE: [string, string, string][] = [
  ['JK and SK', 'No marks. Each skill gets a rating', 'A comment on each area'],
  ['Grades 1 to 3', 'Letters, from A+ down. Below 50 prints as R', 'Work habits, behaviour and a comment for each subject'],
  ['Grades 4 to 8', 'Percentages', 'Work habits, behaviour and a comment for each subject'],
]

const ALSO = [
  { title: 'Progress reports', text: 'For the middle of the term: learning skills and a comment, with no marks.' },
  { title: 'Your own subjects', text: 'Quran, Bible, Arabic or robotics gets its own line beside Math and Language.' },
  { title: 'Comments of the right length', text: 'Set the fewest and the most words, and lock comments while the principal reads them.' },
  { title: 'A design for each grade', text: 'Print one design for kindergarten and another for Grade 8, or change it for one term.' },
  { title: 'Details filled in for you', text: 'Days absent, the homeroom teacher and the Ontario Education Number come from your records.' },
  { title: 'Older versions kept', text: 'Every time you publish a design, the one before it is kept, so you can go back.' },
]

const FAQ: FaqItem[] = [
  {
    q: 'Is it the Ontario provincial report card?',
    a: 'No. It is your school’s own report card, laid out for Ontario schools. Private elementary schools in Ontario may use the provincial one and don’t have to. If you want the Ministry’s own form, it is free on the Ministry’s website.',
  },
  {
    q: 'Can it look like the report card we have now?',
    a: 'Usually, yes. You can change the layout, tables, fonts, colours, logo, signature and wording, and see it with a real student before you publish it. Email us the one you have if you’d like a hand.',
  },
  {
    q: 'Can we use letters for Grades 4 to 6, like public schools do?',
    a: 'Yes. Choose letters, percentages or plain numbers for each grade, and change where each letter starts if your school does it differently.',
  },
  {
    q: 'How do families get them?',
    a: 'By email, sent from SchoolMule to a whole class at once, and in the parent’s own account. You can see who has been emailed. You can also print them.',
  },
  {
    q: 'What if a mark changes after we sent it?',
    a: 'Change the mark and make that report card again. The list shows which report cards are newer than the one the family got, so you know who to email again.',
  },
  {
    q: 'Does AI write the comments?',
    a: 'Only if a teacher asks it to. It can draft a comment from the student’s marks and the teacher’s ratings. The teacher reads it, changes it, and decides what is printed.',
  },
]

export default function ReportCardsPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Report cards"
        path="/features/report-cards"
        under={{ name: 'Product', path: '/product' }}
        pill="For private schools, JK to Grade 8"
        title={<>Report card software for <Accent className="text-brand-ink">small Ontario schools.</Accent></>}
        lead="The marks and comments are already in your teachers’ gradebooks. Make a whole class’s report cards from them, and email them home."
      >
        <HeroScreen
          src="/marketing/screens/report-cards-term.jpg"
          alt="Term 1 report cards: how many are made, ready to email and emailed, for each grade and student"
          url="schoolmule.ca/report-cards"
        />
      </SchoolHero>

      <Split id="reports-sample-title" title="What a family gets." media={<ReportSamples from={FROM} />}>
        <Lead>A PDF with your logo on it: marks, work habits, behaviour and a real comment for each subject.</Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          It’s your school’s report card, and not the Ministry’s form. Private elementary schools <A href={MANUAL}>may use the provincial one, and don’t have to</A>. If you want that one, it’s <A href={FORMS}>free from the Ministry</A>.
        </p>
        <TextLink href={TO.reportCards.href}>What Ontario asks of private schools</TextLink>
      </Split>

      <Section tone="mist" labelledBy="reports-grades-title">
        <Container>
          <div className="grid max-w-3xl gap-5">
            <H2 id="reports-grades-title">Letters, percentages or skills.</H2>
            <Lead>This is how SchoolMule starts. You can change it for any grade.</Lead>
          </div>
          <DataTable
            wide
            caption="What the report card shows for each grade, before you change anything"
            head={['Grade', 'Marks', 'Beside them']}
            rows={BY_GRADE}
          />
          <p className="mt-5 max-w-3xl text-[0.98rem] leading-relaxed text-slate-600">
            Ontario’s public schools use <A href={ASSESSMENT}>letters up to Grade 6, and percentages in Grades 7 and 8</A>. You can set yours to match.
          </p>
        </Container>
      </Section>

      <Split
        id="reports-check-title"
        flip
        title="Know what’s missing before you print."
        media={
          <ScreenFrame
            src="/marketing/screens/gradebook-comments.jpg"
            alt="A teacher’s report card comments for a Grade 5 class, 3 of 12 done"
            url="schoolmule.ca/classes/grade-5-math"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>Teachers write their comments beside the marks. The office sees who’s done, and who isn’t.</Lead>
        <Bullets>
          <li>One page for the term, with every student on it</li>
          <li>Which comments are missing, and in which subject</li>
          <li>One button makes the report cards you don’t have yet</li>
          <li>Who was emailed, and whose report card changed since</li>
        </Bullets>
      </Split>

      <Split
        id="reports-design-title"
        tone="mist"
        title="Make it look like your school."
        media={
          <ScreenFrame
            src="/marketing/screens/report-designer.jpg"
            alt="The report card designer, with a sample Grade 4 report card in the school’s colours"
            url="schoolmule.ca/admin-panel/report-templates"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>Start from one of our designs or a blank page. Add your logo, colours, signature and stamp, and drag each part where you want it.</Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          Nothing changes for families until you publish the design. Until then, try it with a made-up student or one of your own.
        </p>
      </Split>

      <Section labelledBy="reports-also-title">
        <Container className="grid gap-12">
          <H2 id="reports-also-title">Also in the box.</H2>
          <Points three items={ALSO} />
        </Container>
      </Section>

      <PriceStrip from={FROM} title="No fee for each report card.">
        Make them for every student, every term, and make them again when something changes. The gradebook they come from is in the same price.
      </PriceStrip>

      <Section labelledBy="reports-next-title">
        <Container>
          <H2 id="reports-next-title" className="mb-8">Read next.</H2>
          <LinkCards links={[TO.gradebook, TO.reportCards, TO.privateSchools]} />
        </Container>
      </Section>

      <Questions from={FROM} title="Questions schools ask about report cards." items={FAQ} />
    </>
  )
}

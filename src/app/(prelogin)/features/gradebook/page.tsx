import type { Metadata } from 'next'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import { Bullets, DataTable } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import { ScreenFrame } from '@/components/marketing/frames'
import { TO } from '@/components/marketing/guides/links'
import { HeroScreen, Points, PriceStrip, Questions, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { emptyBoxSums, type EmptyBox } from '@/lib/marketing/emptyBox'
import { pageMetadata } from '@/lib/marketing/seo'

// The gradebook, for a school looking for one. Its own part is the worked
// example: what an empty box does to a mark, added up by the app's own engine.

const FROM = 'gradebook'

export const metadata: Metadata = pageMetadata({
  title: 'Small School Gradebook, Report Cards Included',
  description: 'An online gradebook for small schools, JK to Grade 8. Weighted categories, marks that save as you type, and report cards made from the same marks.',
  path: '/features/gradebook',
})

const EMPTY: [EmptyBox, string, string][] = [
  ['blank', 'Left blank', 'Not marked yet. It doesn’t count until there’s a mark in it'],
  ['missing', 'Missing', 'It was never handed in. It counts as zero'],
  ['excused', 'Excused', 'The student was away or doesn’t have to do it. It never counts'],
]

const ALSO = [
  { title: 'Set up once, use it again', text: 'Next term can start with last term’s categories, weights and assessments already in place.' },
  { title: 'A fair class average', text: 'Leave a student out of the class average, and every one of their own marks stays.' },
  { title: 'Modified work', text: 'Mark a grade as modified for a student who works on different expectations.' },
  { title: 'Kindergarten is different', text: 'JK and SK classes rate skills. There are no marks to add up.' },
  { title: 'The office can look in', text: 'A principal can open any class’s gradebook, without asking the teacher for a file.' },
  { title: 'On the phone too', text: 'Use it in a browser, or in the SchoolMule app for iPhone and Android.' },
]

const FAQ: FaqItem[] = [
  {
    q: 'Can each teacher set their own categories and weights?',
    a: 'Yes. Every class has its own categories, such as projects, homework, quizzes and tests, and its own weight for each one. If your school wants every class to count them the same way, agree on the weights first and each teacher sets them up once.',
  },
  {
    q: 'Do parents see a mark the moment it is typed?',
    a: 'No. Marks stay private until the teacher publishes them. After that, each family sees their own child’s published work, and averages made from published work only.',
  },
  {
    q: 'Does it use letters or percentages?',
    a: 'Teachers type the score, such as 17 out of 20, and the gradebook works out the percentage. The report card then prints a letter or a percentage, and you choose which for each grade.',
  },
  {
    q: 'Can it bring in marks from a spreadsheet or Google Classroom?',
    a: 'No. Marks are typed in, or they come from quizzes and work handed in on SchoolMule. Going the other way is easy: any class exports to Excel.',
  },
  {
    q: 'What happens to the marks when a teacher leaves?',
    a: 'They stay with the school. The marks belong to the class, so the office can open them and give the class to another teacher.',
  },
]

export default function GradebookPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Gradebook"
        path="/features/gradebook"
        under={{ name: 'Product', path: '/product' }}
        pill="For small schools, JK to Grade 8"
        title={<>A gradebook for small schools that <Accent className="text-brand-ink">fills in the report card.</Accent></>}
        lead="Teachers type a mark once. SchoolMule adds it up, shows it to the family when the teacher is ready, and puts it on the report card."
      >
        <HeroScreen
          src="/marketing/screens/gradebook-class.jpg"
          alt="A Grade 5 Math gradebook: projects, homework, quizzes and unit tests, with each student’s total"
          url="schoolmule.ca/classes/grade-5-math"
        />
      </SchoolHero>

      <Section labelledBy="gradebook-empty-title" className="pt-10 sm:pt-12 lg:pt-16">
        <Container>
          <div className="grid max-w-3xl gap-5">
            <H2 id="gradebook-empty-title">An empty box can mean three things.</H2>
            <Lead>
              In a spreadsheet it’s a zero or it’s nothing, and that depends on who wrote the formula. Here the teacher says which, and it can change a mark by seven points.
            </Lead>
          </div>
          <DataTable
            wide
            caption="What an empty third quiz does to a student’s mark"
            head={['The third quiz', 'What it means', 'Quiz average', 'Term mark']}
            rows={EMPTY.map(([box, name, meaning]) => {
              const sums = emptyBoxSums(box)
              return [name, meaning, sums.quizzes, sums.term]
            })}
          />
          <p className="mt-5 max-w-3xl text-[0.98rem] leading-relaxed text-slate-600">
            The example: 18 and 16 out of 20 on the first two quizzes, 90% on homework, 85% on projects and 80% on tests. Quizzes are worth 25, homework 15, projects 20 and tests 40.
          </p>
        </Container>
      </Section>

      <Split
        id="gradebook-type-title"
        tone="mist"
        title="Type a mark, and it’s saved."
        media={
          <ScreenFrame
            src="/marketing/screens/gradebook-scores.jpg"
            alt="Three quizzes for a Grade 5 class, with a score for each student and the total for quizzes"
            url="schoolmule.ca/classes/grade-5-math"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>There’s no Save button to forget. Totals change as the teacher types.</Lead>
        <Bullets>
          <li>Categories and weights do the adding up</li>
          <li>A mark above the maximum gets a warning</li>
          <li>Any class exports to Excel</li>
        </Bullets>
      </Split>

      <Split
        id="gradebook-publish-title"
        flip
        title="Families see it when the teacher is ready."
        media={
          <ScreenFrame
            src="/marketing/screens/teacher-published.jpg"
            alt="A quiz just published, with emails going to 12 families"
            url="schoolmule.ca/classes/grade-5-math"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>
          Parents don’t see a mark until the teacher publishes it. Then each family gets one email with what’s new, and a link to ask the teacher about it.
        </Lead>
        <TextLink href="/for/parents">What parents see</TextLink>
      </Split>

      <Split
        id="gradebook-comments-title"
        tone="mist"
        title="Report card comments, beside the marks."
        media={
          <ScreenFrame
            src="/marketing/screens/gradebook-comments.jpg"
            alt="Report card comments for a Grade 5 class, with work habits, behaviour and a comment for each student"
            url="schoolmule.ca/classes/grade-5-math"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>
          Work habits, behaviour and a comment, next to each student’s mark. AI can write a first draft from the marks and the teacher’s ratings, and the teacher edits it.
        </Lead>
        <TextLink href="/features/report-cards">How the report cards are made</TextLink>
      </Split>

      <Section labelledBy="gradebook-also-title">
        <Container className="grid gap-12">
          <H2 id="gradebook-also-title">The small things teachers ask for.</H2>
          <Points three items={ALSO} />
        </Container>
      </Section>

      <PriceStrip from={FROM} title="The gradebook comes with everything else.">
        Report cards, attendance, registration and messages are in the same price, for every teacher you have. Nothing is an extra.
      </PriceStrip>

      <Section labelledBy="gradebook-not-title">
        <Container className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
          <H2 id="gradebook-not-title">When it isn’t the right one.</H2>
          <div>
            <Lead>It’s made for a whole school. If you’re one teacher with one class, a spreadsheet may be all you need.</Lead>
            <Bullets>
              <li>It doesn’t bring in marks from a spreadsheet or from Google Classroom</li>
              <li>It’s for JK to Grade 8</li>
              <li>Its screens are in English</li>
            </Bullets>
          </div>
        </Container>
      </Section>

      <Section tone="mist" labelledBy="gradebook-next-title">
        <Container>
          <H2 id="gradebook-next-title" className="mb-8">Read next.</H2>
          <LinkCards links={[TO.makeReportCards, TO.spreadsheets, TO.cost]} />
        </Container>
      </Section>

      <Questions from={FROM} title="Questions schools ask about the gradebook." items={FAQ} />
    </>
  )
}

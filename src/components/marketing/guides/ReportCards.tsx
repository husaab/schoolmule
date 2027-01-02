import { A, Bullets, DataTable, Heading, Numbers, P, StartBox, Sub } from '../article/prose'
import ReportSamples from '../ReportSamples'
import { Accent } from '../ui'
import { TO } from './links'
import type { Guide } from './types'

// Ontario's own pages, read on the date in PAGE_UPDATED.
const MANUAL = 'https://files.ontario.ca/edu-private-schools-policy-procedures-manual-2013-en-2021-11-25.pdf'
const ASSESSMENT = 'https://www.ontario.ca/page/student-assessment-evaluations-and-report-cards'

function Body() {
  return (
    <>
      <P>
        A private elementary school in Ontario doesn’t have to use the provincial report card. The Ministry’s manual says private schools <A href={MANUAL}>may use it, and are not required to</A>.
      </P>
      <P>
        You do need a common way of reporting to parents. It’s one of the seven things an inspector looks for when they visit a new school. So the real question is which report card, and who keeps it the same in every classroom.
      </P>

      <Heading id="what-it-includes">What the provincial report card includes</Heading>
      <P>If you follow the Ontario curriculum, parents will compare your report card with the one their neighbour’s child gets. Here is what that one has.</P>
      <Sub>JK and SK: the Kindergarten Communication of Learning</Sub>
      <P className="mt-2">There are no marks. Teachers write comments on <A href="https://www.ontario.ca/page/kindergarten-communication-learning">four areas</A>:</P>
      <Bullets>
        <li>foundations of language and mathematics</li>
        <li>problem solving and innovating</li>
        <li>self-regulation and well-being</li>
        <li>belonging and contributing</li>
      </Bullets>
      <P>Each comment covers key learning, growth and next steps, with an example. Families get an early observations report in the fall and two full ones later in the year.</P>
      <Sub>Grades 1 to 6</Sub>
      <P className="mt-2"><A href={ASSESSMENT}>Letter grades</A> for each subject, with comments.</P>
      <Sub>Grades 7 and 8</Sub>
      <P className="mt-2"><A href={ASSESSMENT}>Percentage marks</A>, with comments.</P>
      <Sub>Every grade from 1 up: learning skills</Sub>
      <P className="mt-2">Six of them: responsibility, organization, independent work, collaboration, initiative and self-regulation.</P>
      <P>
        The blank forms are free on the Ministry’s <A href="https://www.ontario.ca/page/elementary-and-secondary-report-card-templates">report card templates page</A>, in public and Catholic versions.
      </P>

      <Heading id="when">When they go home</Heading>
      <P>In public schools, Grades 1 to 8 get <A href={ASSESSMENT}>three reports a year</A>:</P>
      <DataTable
        caption="When public schools in Ontario send reports home"
        head={['Report', 'When']}
        rows={[
          ['Fall progress report', 'October 20 to November 20'],
          ['First report card', 'January 20 to February 20'],
          ['Second report card', 'End of the school year, in June'],
        ]}
      />
      <P>The fall one has no marks. It says whether a child is progressing “very well”, “well” or “with difficulty” in each subject.</P>
      <P>Your dates are yours to set. Many parents expect something close to these, and it helps when a child moves to or from a public school.</P>

      <Heading id="choosing">Choosing yours</Heading>
      <Bullets>
        <li><strong>Use the provincial format if</strong> you teach the Ontario curriculum, you have students who may move to a public school, or your families ask for it.</li>
        <li><strong>Use your own if</strong> you teach subjects the provincial form has no place for. A faith school may want religious studies beside math. A Montessori school may report on skills and lessons, and not on marks.</li>
        <li><strong>Or mix them.</strong> Keep the Ontario subjects, grades and learning skills, and add your own lines. It’s a good answer for many small schools, because parents recognize it and your own subjects aren’t pushed onto a second sheet.</li>
      </Bullets>
      <P>Whatever you choose, decide these six things once, for the whole school:</P>
      <Numbers>
        <li>Which subjects appear, and in what order.</li>
        <li>Letters, percentages or skills, by grade.</li>
        <li>How much a test, a project and daily work count.</li>
        <li>How long a comment is, and what it must include.</li>
        <li>Who reads every report card before it goes home.</li>
        <li>How absences and lates are counted.</li>
      </Numbers>
      <P>Write them on one page. New teachers will thank you in November.</P>

      <Heading id="comments">Writing comments that parents read</Heading>
      <P>A comment should answer three questions: what can my child do, how do you know, and what comes next?</P>
      <P>Here’s an example for Grade 4 math:</P>
      <blockquote className="mt-5 border-l-4 border-brand pl-5 text-lg leading-[1.7] text-slate-700">
        Sara multiplies two-digit numbers accurately and can explain her steps, as she showed in our bake sale project. Her next step is to estimate first, so that she can spot an answer that doesn’t make sense. Asking “about how much?” at the grocery store is good practice.
      </blockquote>
      <P>Keep them short. Say one true, specific thing, and leave out anything you wouldn’t say to the parent’s face.</P>

      <Heading id="making-them">Making them without losing a weekend</Heading>
      <P>
        The slow part is copying: marks from a spreadsheet into a document, then the next child, then the next. Every copy is a chance to put the wrong mark on the wrong child’s report.
      </P>
      <P>
        The fix is to keep marks in one place all term, and let the report card read from it. A careful person can do that with a spreadsheet and mail merge. Software does it for you.
      </P>
      <P>
        SchoolMule is the one we make, for JK to Grade 8. Teachers keep marks and comments in a gradebook, and the school <A href="/features/report-cards">makes a whole class’s report cards at once</A>, as PDFs with its own logo. Kindergarten is reported on skills, and subjects like Arabic or Bible sit beside Math. It makes its own report card, not the Ministry’s form, so look at the samples before you decide if it suits you.
      </P>
      <div className="mt-10"><ReportSamples from="guide-report-cards" /></div>
      <StartBox from="guide-report-cards" title="Make one with your own class.">
        Put in one real class, enter a few marks, and print a report card. It’s free for 30 days, and you don’t need a card to start.
      </StartBox>
    </>
  )
}

export const reportCards: Guide = {
  slug: 'ontario-private-school-report-cards',
  path: '/guides/ontario-private-school-report-cards',
  name: 'Ontario report cards',
  metaTitle: 'Ontario Report Cards for Private Schools: What’s Required',
  description: 'Private elementary schools in Ontario can use the provincial report card or their own. What the official ones include, when they go home, and how to choose.',
  title: <>Ontario report cards for private schools: <Accent className="text-brand-ink">what’s required</Accent></>,
  headline: 'Ontario report cards for private schools: what’s required, and what you can choose',
  lead: 'What you must do, what you can choose, and how to make them without losing a weekend.',
  checked: 'Checked against the Ministry’s pages on',
  card: TO.reportCards.text,
  og: { title: 'Report cards for an Ontario', accent: 'private school.', sub: 'What you must do, and what you can choose.', image: '/marketing/reports/report-card-grade5-p2.jpg' },
  contents: [
    { id: 'what-it-includes', label: 'What the provincial one includes' },
    { id: 'when', label: 'When they go home' },
    { id: 'choosing', label: 'Choosing yours' },
    { id: 'comments', label: 'Comments parents read' },
    { id: 'making-them', label: 'Making them' },
  ],
  related: [TO.makeReportCards, TO.start, TO.cost],
  Body,
}

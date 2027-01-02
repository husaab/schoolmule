import { FREE_THEN_LINE } from '@/lib/marketing/pricing'
import { A, Bullets, DataTable, Heading, Note, Numbers, P, StartBox } from '../article/prose'
import { Accent } from '../ui'
import { TO } from './links'
import type { Guide } from './types'

// Ontario's own pages, read on the date in PAGE_UPDATED. Check each one again
// before changing that date: this is a guide to the law.
const ACT = 'https://www.ontario.ca/laws/statute/90e02'
const PRIVATE_SCHOOLS = 'https://www.ontario.ca/page/private-schools'
const NOTICE = 'https://www.ontario.ca/page/private-schools-notice-intention-operate-private-school'
const MANUAL = 'https://files.ontario.ca/edu-private-schools-policy-procedures-manual-2013-en-2021-11-25.pdf'
const OFIS = 'https://ofis.ca/how-to-register-a-school-in-ontario'

function Body() {
  return (
    <>
      <P>
        You don’t need a licence to open a private school in Ontario. You need five or more students of compulsory school age, a principal, a place you’re allowed to run a school in, and a form sent to the Ministry of Education by September 1. Someone from the Ministry then visits, usually in your first 30 days.
      </P>
      <P>Here is each part, in the order you’ll meet it.</P>

      <Heading id="are-you-a-school">1. Check that you’re a private school</Heading>
      <P>
        The Education Act defines a private school as a place that teaches <A href={ACT}>five or more pupils of compulsory school age</A>, at any time between 9 a.m. and 4 p.m. on a school day, in any elementary or secondary subject.
      </P>
      <P>
        The part people miss is “compulsory school age”. In Ontario that starts <A href={ACT}>the September after a child turns six, or that same September if they turn six by the first day of school</A>. Your JK and SK children are welcome, but most of them don’t count toward the five.
      </P>
      <P>Look closely at two cases:</P>
      <Bullets>
        <li><strong>Only preschool and kindergarten.</strong> Without five children aged six or older, you don’t meet the definition yet. Ask the Ministry about child care licensing before you sign a lease.</li>
        <li><strong>Children under four.</strong> The child care law excuses private schools from a licence only for <A href="https://www.ontario.ca/laws/statute/14c11">pupils who are four or older, or who turn four by the end of that year</A>. Younger children usually mean a child care licence.</li>
      </Bullets>

      <Heading id="free-to-choose">2. Know what you’re free to choose</Heading>
      <P>
        Ontario doesn’t fund, license or accredit private schools. An elementary private school <A href={PRIVATE_SCHOOLS}>isn’t inspected and doesn’t have to follow the Ontario curriculum</A>. Your principal and teachers don’t need Ontario College of Teachers certification.
      </P>
      <P>
        Parents will still ask about all of it, so decide early and write your answers down. The Ministry gives parents <A href={PRIVATE_SCHOOLS}>a list of questions to ask a private school</A>: your curriculum, police checks, fee contracts, refunds, complaints and insurance. Use it as your to-do list.
      </P>
      <P>High schools are different. To give credits toward the Ontario diploma, a school must ask for an inspection and pass it.</P>

      <Heading id="a-place">3. Find a place, and ask the city first</Heading>
      <P>
        The Ministry doesn’t check your building. Your city does. A school has to meet <A href={OFIS}>the zoning, fire, health and building rules where it is</A>.
      </P>
      <P>
        Call the planning department before you sign. Ask one question: “Is a private school allowed at this address?” A church hall or an office unit may look perfect and still need a zoning change, and that can take months.
      </P>

      <Heading id="notice-of-intention">4. Send the Notice of Intention by September 1</Heading>
      <P>
        This is the form that makes you a school. Every private school sends it every year, and <A href={ACT}>a school that doesn’t can’t operate</A>.
      </P>
      <P>For your first one:</P>
      <Numbers>
        <li>Email the OnSIS help desk at onsis_sison@ontario.ca and ask for a new school account.</li>
        <li>Fill in the form in OnSIS, the Ministry’s online system.</li>
        <li>Mail <A href={NOTICE}>a $300 certified cheque or money order</A>, payable to the Minister of Finance, with the school’s name on the back. You pay this once.</li>
      </Numbers>
      <P>
        The deadline is September 1. Don’t aim for it. Ask for your account in the spring, so a slow reply doesn’t cost you a year. A school that isn’t offering credits <A href={MANUAL}>can only start in September</A>.
      </P>

      <Heading id="the-visit">5. Get ready for the visit</Heading>
      <P>
        Once you’re open, an inspector comes to confirm that you’re a school. It’s normally within 30 days and without an appointment. The <A href={MANUAL}>Ministry’s manual</A> lists what they look for:
      </P>
      <Bullets>
        <li>a principal in charge of the school</li>
        <li>control over what is taught</li>
        <li>control over the quality of teaching and how students are evaluated</li>
        <li>one assessment policy for the whole school</li>
        <li>one way of reporting to parents</li>
        <li>one attendance policy for the whole school</li>
        <li>a central office where student records are kept safely</li>
      </Bullets>
      <P>
        Four of those seven are about records: marks, reports, attendance and files. Have them running in the first week, even if the first week is eleven children in two rooms.
      </P>
      <P>
        If the visit goes well, you get a school number (a BSID) and a place on the public list of private schools. Until then, the manual asks you to say only that you’re “in the process of being validated”. You can never say the Ministry approved or accredited you.
      </P>

      <Heading id="records">6. Set up your records before the first day</Heading>
      <P>You need a place for five things:</P>
      <Bullets>
        <li><strong>Registration.</strong> Names, birth dates, guardians, emergency contacts, allergies, and who may pick each child up.</li>
        <li><strong>Attendance.</strong> Every child, every day.</li>
        <li><strong>Marks and comments.</strong> Kept the same way in every class.</li>
        <li><strong>Report cards.</strong> Private schools <A href={MANUAL}>may use Ontario’s report card, and don’t have to</A>. Whatever you pick, use one across the school. We wrote <A href={TO.reportCards.href}>a guide to choosing</A>.</li>
        <li><strong>Messages home.</strong> One place, so a question doesn’t get lost in someone’s phone.</li>
      </Bullets>
      <P>
        You’ll also need a fire drill log. The Fire Code asks private schools for <A href="https://www.ontario.ca/laws/regulation/070213">at least three evacuation drills in the fall term and three in the spring</A>. And expect to hear from your health unit, because Ontario’s <A href="https://www.ontario.ca/laws/statute/90i01">school immunization law</A> covers private schools too.
      </P>
      <P>
        All of it fits on one page: here is <A href={TO.checklist.href}>the records checklist</A>, free to print. Paper and spreadsheets work for ten students. They get hard somewhere around thirty, usually the week report cards are due.
      </P>
      <StartBox from="guide-start-records" title="Or have it all in one place by tonight.">
        SchoolMule keeps your student files, attendance, marks, report cards and messages together, from JK to Grade 12. Set it up yourself. {FREE_THEN_LINE}, with no card.
      </StartBox>

      <Heading id="calendar">A calendar for opening in September</Heading>
      <DataTable
        caption="What to do, month by month, before a September opening"
        head={['When', 'Do this']}
        rows={[
          ['January to February', 'Write your plan: grades, fees, number of students, curriculum. Look for a building and call the city.'],
          ['March to April', 'Choose a principal. Talk to an insurer and a lawyer. Open registration.'],
          ['May to June', 'Ask for your OnSIS account. Sign the lease once zoning is clear. Hire.'],
          ['July', 'Write your attendance, assessment and reporting policies. Set up your records.'],
          ['August', 'Send the Notice of Intention and the $300. Fire safety, police checks, emergency contacts.'],
          ['September 1', 'Last day for the Notice of Intention.'],
          ['First 30 days', 'The Ministry’s visit.'],
        ]}
      />

      <Heading id="help">Where to get help</Heading>
      <Bullets>
        <li><A href={PRIVATE_SCHOOLS}>The Ministry’s private schools page</A>, and the Private Schools and International Education Unit at fsb.psie@ontario.ca or 416-325-1981.</li>
        <li><A href={OFIS}>The Ontario Federation of Independent Schools</A>. Its Principals Course covers how to run an independent school, and you don’t need to be a member to take it.</li>
      </Bullets>

      <Note title="Rules may change.">
        <p>
          In December 2026 the education minister <A href="https://www.cp24.com/politics/queens-park/2026/12/03/the-buck-stops-with-me-ontario-education-minister-promises-for-profit-private-school-reforms/">ordered more inspections and promised reform</A> after news reports about online credit schools. It’s aimed at high school credits, but check the Ministry’s page before you rely on any date here.
        </p>
        <p className="mt-3">
          The Ministry’s manual dates from 2013, and <A href="https://www.ontario.ca/page/private-schools-policy-and-procedures-manual-0">the Ministry says some of it is out of date</A>. When the manual and the website disagree, go by the website, or call.
        </p>
      </Note>
      <P>Found something here that has changed? <A href="/contact">Tell us</A> and we’ll fix it.</P>
    </>
  )
}

export const startASchool: Guide = {
  slug: 'start-a-private-school-in-ontario',
  path: '/guides/start-a-private-school-in-ontario',
  name: 'Start a private school',
  metaTitle: 'How to Start a Private School in Ontario: Steps and Dates',
  description: 'What Ontario asks of a new private school, in order: five students, the Notice of Intention by September 1, the $300 fee, and the visit in your first month.',
  title: <>How to start a private school <Accent className="text-brand-ink">in Ontario</Accent></>,
  headline: 'How to start a private school in Ontario',
  lead: 'The steps, the dates and the one form that matters, for a school that opens in September.',
  checked: 'A plain guide, not legal advice. Checked against the Ministry’s pages on',
  card: TO.start.text,
  og: { title: 'How to start a private school', accent: 'in Ontario.', sub: 'The five-student rule, the one form, the fee and the first visit.', image: '/marketing/screens/admin-approvals.jpg' },
  contents: [
    { id: 'are-you-a-school', label: 'Are you a private school?' },
    { id: 'free-to-choose', label: 'What you’re free to choose' },
    { id: 'a-place', label: 'A place to run it' },
    { id: 'notice-of-intention', label: 'The Notice of Intention' },
    { id: 'the-visit', label: 'The Ministry’s visit' },
    { id: 'records', label: 'Your records' },
    { id: 'calendar', label: 'Month by month' },
    { id: 'help', label: 'Where to get help' },
  ],
  related: [TO.checklist, TO.reportCards, TO.newSchools],
  Body,
}

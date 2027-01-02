import { startingPrice } from '@/lib/billing'
import { A, P } from '../article/prose'
import { Accent } from '../ui'
import { OUR_SCHOOLS, OURS, YearTable } from './ours'
import type { Comparison } from './types'

const EDITIONS = 'https://edu.google.com/workspace-for-education/editions/compare-editions/'
const GUARDIANS = 'https://support.google.com/edu/classroom/answer/6386354?hl=en'
const ELIGIBLE = 'https://knowledge.workspace.google.com/admin/getting-started/editions/qualifications-for-google-workspace-for-education'
const LICENCES = 'https://knowledge.workspace.google.com/admin/getting-started/editions/google-workspace-for-education-pricing-and-licensing'

export const googleClassroom: Comparison = {
  slug: 'google-classroom-and-spreadsheets',
  path: '/compare/google-classroom-and-spreadsheets',
  product: 'Google Classroom',
  metaTitle: 'Google Classroom and Sheets, or a School System?',
  description: 'Google Classroom hands out and marks work, free for schools that qualify. What a small private school still has to do in spreadsheets, and when that is enough.',
  title: <>Google Classroom and spreadsheets, <Accent className="text-brand-ink">or a school system?</Accent></>,
  headline: 'Google Classroom and spreadsheets, or a school system?',
  lead: 'Many small schools run on both. Here is where that works, and where it starts to cost you weekends.',
  card: 'Free for schools that qualify. What it covers, and what stays in your spreadsheets.',
  inShort: (
    <P>
      Google Classroom is very good at handing out work, collecting it and marking it. The rest of a school (attendance, report cards, registration, family records) usually ends up in spreadsheets beside it. You don’t have to choose one: schools can keep Classroom for classwork and use SchoolMule for the rest.
    </P>
  ),
  whoFor: {
    them: <>K-12 schools and universities that are <A href={ELIGIBLE}>“government-recognized, accredited”</A>. Google decides who qualifies. We didn’t find how it treats an Ontario private school, so apply before you count on it.</>,
    us: OUR_SCHOOLS,
  },
  price: (
    <>
      <P>
        Education Fundamentals, which includes Classroom, is <A href={EDITIONS}>free for schools that qualify</A>. Education Plus was C$7.80 a person each year when we looked, with <A href={LICENCES}>at least 50 licences</A>. SchoolMule starts at {startingPrice()} a month:
      </P>
      <YearTable keys={['schoolmule', 'schoolmule-monthly']} />
    </>
  ),
  rows: [
    { what: 'Assignments and quizzes', them: 'Yes', us: 'Yes, when your school turns on the student portal' },
    { what: 'Gradebook', them: 'Yes, for each class. Marks can go to Sheets', us: OURS.gradebook },
    { what: 'Report cards', them: 'We didn’t see any in its help pages. Schools build them in Docs or Sheets', us: OURS.reportCards },
    { what: 'Attendance', them: <>Its table lists <A href={EDITIONS}>attendance under Meet</A>, for video calls</>, us: OURS.attendance },
    { what: 'What parents get', them: <>An email of missing and upcoming work, daily or weekly. <A href={GUARDIANS}>“Email summaries do not include grades.”</A></>, us: 'Published grades with the teacher’s feedback, attendance, report cards and messages' },
    { what: 'Registration', them: 'Google Forms, into a spreadsheet', us: OURS.registration },
    { what: 'One record for each student', them: 'Your own spreadsheet', us: 'Yes' },
  ],
  chooseThem: [
    'You have under about 20 students and someone who likes spreadsheets.',
    'You only need to hand out and collect work.',
    'You have no budget, and your school qualifies.',
  ],
  chooseUs: [
    'Making report cards from spreadsheets costs you a weekend each term.',
    'Two people keep two versions of the same student list.',
    'Parents ask for marks by text, email and at the door.',
    'You want to keep Classroom for classwork, and have one place for everything else.',
  ],
  moving: (
    <P>
      Import your student list straight from the spreadsheet you have: SchoolMule matches the columns for you, and you can change any of them. Teachers can keep using Classroom while they get used to it, and staff and students can sign in to SchoolMule with Google.
    </P>
  ),
}

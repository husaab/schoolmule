import { RATE_URL, USD_TO_CAD } from '@/lib/marketing/softwarePrices'
import { A, P } from '../article/prose'
import { Accent } from '../ui'
import { NOT_SEEN, OUR_SCHOOLS, OURS, YearTable } from './ours'
import type { Comparison } from './types'

const PRICING = 'https://www.dreamclass.io/pricing/'
const ACADEMIC = 'https://www.dreamclass.io/feature/academic-management/'
const STUDENTS = 'https://www.dreamclass.io/feature/student-management/'
const MONEY = 'https://www.dreamclass.io/feature/financial-management/'

export const dreamClass: Comparison = {
  slug: 'dreamclass',
  path: '/compare/dreamclass',
  product: 'DreamClass',
  metaTitle: 'DreamClass Pricing, and How SchoolMule Compares',
  description: 'DreamClass costs US$99 to US$149 a month for up to 100 students. What that is in Canadian dollars, what each system covers, and which one suits your school.',
  title: <>SchoolMule and DreamClass: <Accent className="text-brand-ink">which suits your school?</Accent></>,
  headline: 'SchoolMule and DreamClass: which suits a small Ontario school?',
  lead: 'What each one costs in Canadian dollars, what each one covers, and when to choose the other.',
  card: 'From US$99 a month for up to 100 students. Covers high school, tuition plans and homeschool groups.',
  inShort: (
    <P>
      DreamClass covers more kinds of school: high school transcripts, tuition instalments and homeschool groups. SchoolMule covers one kind, a small Ontario private school from JK to Grade 8, and costs less for a school with under 50 students.
    </P>
  ),
  whoFor: {
    them: <>Its site has pages for <A href="https://www.dreamclass.io/dreamclass-for-k-12-schools/">K-12 schools</A>, homeschool groups and vocational schools.</>,
    us: OUR_SCHOOLS,
  },
  price: (
    <>
      <P>
        DreamClass charges by the size of your school. Up to 100 students is <A href={PRICING}>US$99 a month if you pay for a year, or US$149 month to month</A>. Up to 300 is US$189 or US$279. There’s no set-up fee, and its terms say <A href="https://www.dreamclass.io/terms-and-conditions/">all fees are in U.S. dollars</A>.
      </P>
      <YearTable keys={['dreamclass', 'dreamclass-monthly', 'schoolmule', 'schoolmule-monthly']}>
        US prices are changed at <A href={RATE_URL}>the Bank of Canada’s rate for December 31, 2026</A>, {USD_TO_CAD}.
      </YearTable>
      <P>At 100 students DreamClass is a little less if you pay yearly. At 40 and at 200, SchoolMule is.</P>
    </>
  ),
  rows: [
    { what: 'Grades', them: <>K to 12, with <A href={ACADEMIC}>report cards and transcripts</A></>, us: OURS.grades },
    { what: 'Attendance', them: <>Yes, with <A href={STUDENTS}>automatic absence alerts to parents</A></>, us: 'Yes. No automatic absence alerts' },
    { what: 'Gradebook', them: 'Yes', us: OURS.gradebook },
    { what: 'Report cards', them: <A href={ACADEMIC}>Yes, for a whole class at once</A>, us: OURS.reportCards },
    { what: 'JK and SK on skills', them: NOT_SEEN, us: 'Yes' },
    { what: 'Registration forms', them: 'Yes', us: OURS.registration },
    { what: 'Tuition', them: <A href={MONEY}>One-time or instalment plans</A>, us: OURS.tuition },
    { what: 'Text messages', them: <>An add-on, <A href={PRICING}>for U.S. messaging only</A></>, us: 'None' },
    { what: 'Timetable', them: 'Yes', us: OURS.timetable },
    { what: 'Phone app', them: 'iPhone and Android', us: OURS.app },
    { what: 'Free trial', them: <A href={PRICING}>30 days, no card</A>, us: OURS.trial },
  ],
  chooseThem: [
    'You teach Grades 9 to 12 and need transcripts.',
    'You want tuition plans in the same system as your marks.',
    'You run a homeschool group or a vocational school.',
    'You want parents told automatically when a child is absent.',
    'You have close to 100 students, you can pay for a year, and price decides it.',
  ],
  chooseUs: [
    'You have under 50 students.',
    'You want JK and SK reported on skills, and Grades 1 to 8 on marks.',
    'You teach subjects like Arabic, Quran or Bible and want them on the same report card.',
    'You want one price in Canadian dollars.',
    'You keep tuition in QuickBooks Online and want it to stay there.',
  ],
  moving: (
    <P>
      Export your students as a spreadsheet and import it into SchoolMule: it matches the columns for you, and you can change any of them. Or send us the file and we’ll bring it in. Both products are free for 30 days, so you can try the same class in each.
    </P>
  ),
}

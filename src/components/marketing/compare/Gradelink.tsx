import { RATE_URL, USD_TO_CAD } from '@/lib/marketing/softwarePrices'
import { A, P } from '../article/prose'
import { Accent } from '../ui'
import { NOT_SEEN, OUR_SCHOOLS, OURS, YearTable } from './ours'
import type { Comparison } from './types'

const HOME = 'https://gradelink.com/'
const FAQS = 'https://gradelink.com/faqs/'
const TEXTS = 'https://gradelink.com/text-and-voice/'

export const gradelink: Comparison = {
  slug: 'gradelink',
  path: '/compare/gradelink',
  product: 'Gradelink',
  metaTitle: 'Gradelink Pricing, and How SchoolMule Compares',
  description: 'Gradelink starts at US$125 a month plus a one-time start-up fee, by quote. How that compares with SchoolMule’s public prices for a small Ontario school.',
  title: <>SchoolMule and Gradelink: <Accent className="text-brand-ink">which suits your school?</Accent></>,
  headline: 'SchoolMule and Gradelink: which suits a small Ontario school?',
  lead: 'Gradelink’s starting price in Canadian dollars, what each one covers, and when to choose the other.',
  card: 'Starts at US$125 a month plus a start-up fee, by quote. Used by over 2,100 private schools.',
  inShort: (
    <P>
      Gradelink is the older and much bigger company, with phone support and text messages that work in Canada. You get its price by asking for a quote. SchoolMule shows its prices, and you can set up your school and try it before you talk to anyone.
    </P>
  ),
  whoFor: {
    them: <><A href={HOME}>Private schools</A>. Its site says it has 25 years behind it and serves over 2,100 of them.</>,
    us: OUR_SCHOOLS,
  },
  price: (
    <>
      <P>
        Gradelink <A href={FAQS}>“starts at $125/month”</A>, in US dollars. The rest depends on how many students you have and which premium features you add. There’s also a one-time start-up fee, and the page doesn’t say how much it is.
      </P>
      <YearTable keys={['gradelink', 'schoolmule', 'schoolmule-monthly']}>
        The US price is changed at <A href={RATE_URL}>the Bank of Canada’s rate for December 31, 2026</A>, {USD_TO_CAD}. “Ask” means the company gives you a quote.
      </YearTable>
    </>
  ),
  rows: [
    { what: 'Grades', them: <>Through high school, with <A href={HOME}>transcripts, GPA and honour roll</A></>, us: OURS.grades },
    { what: 'Attendance', them: <>Yes. Parents can <A href="https://gradelink.com/absence-notifications/">report an absence from the app</A></>, us: OURS.attendance },
    { what: 'Gradebook', them: 'Yes', us: OURS.gradebook },
    { what: 'Report cards', them: 'Yes', us: OURS.reportCards },
    { what: 'JK and SK on skills', them: NOT_SEEN, us: 'Yes' },
    { what: 'Registration forms', them: 'Yes, as a premium feature', us: OURS.registration },
    { what: 'Tuition', them: 'Yes. Automatic payments are a premium feature', us: OURS.tuition },
    { what: 'Text messages', them: <>Voice and text, as an extra, <A href={TEXTS}>in the U.S. and Canada</A></>, us: 'None' },
    { what: 'Timetable', them: 'Yes', us: OURS.timetable },
    { what: 'Phone app', them: 'Yes', us: OURS.app },
    { what: 'Free trial', them: 'We saw a demo and a quote, and no trial', us: OURS.trial },
  ],
  chooseThem: [
    'You want a company with a long record and a lot of schools behind it.',
    'You want to phone someone when something goes wrong.',
    'You need text or voice messages to parents in Canada.',
    'Your high school needs a GPA on its transcripts.',
    'You want tuition collected in the same system.',
  ],
  chooseUs: [
    'You want to see the price before you talk to anyone.',
    'You want to try it with your own class first, free and without a card.',
    'You have under 50 students and a small budget.',
    'You want JK and SK on skills, and your own subjects on the report card.',
  ],
  moving: (
    <P>
      Export your students as a spreadsheet and import it into SchoolMule: it matches the columns for you, and you can change any of them. Or send us the file and we’ll bring it in. Download your past report cards as well, and keep them with your school’s records.
    </P>
  ),
}

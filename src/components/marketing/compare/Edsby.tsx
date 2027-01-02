import { A, P } from '../article/prose'
import { Accent } from '../ui'
import { OUR_SCHOOLS, OURS, YearTable } from './ours'
import type { Comparison } from './types'

const FAQS = 'https://www.edsby.com/faqs/'
const PRIVATE = 'https://www.edsby.com/edsby-for-private-schools/'
const DISTRICTS = 'https://www.edsby.com/edsby-for-districts/'
const LANGUAGES = 'https://www.edsby.com/help/language-support-in-edsby/'

export const edsby: Comparison = {
  slug: 'edsby',
  path: '/compare/edsby',
  product: 'Edsby',
  metaTitle: 'Edsby Pricing for Small Private Schools',
  description: 'Edsby starts at $5 a student for districts and says private schools under 2,000 students pay much more. What that means for a small Ontario private school.',
  title: <>SchoolMule and Edsby: <Accent className="text-brand-ink">which suits your school?</Accent></>,
  headline: 'SchoolMule and Edsby: which suits a small Ontario school?',
  lead: 'Edsby is well known in Ontario’s school boards. Here is what its own site says about price for a small private school.',
  card: 'Used by 18 Ontario school boards. Private schools under 2,000 students are asked to contact them.',
  inShort: (
    <P>
      Edsby is built for school boards and larger schools, and works beside a student records system you already have. SchoolMule is that records system, for schools with up to about 300 students.
    </P>
  ),
  whoFor: {
    them: <><A href={DISTRICTS}>School districts</A>, 18 of Ontario’s 72 among them, and <A href={PRIVATE}>more than 80 independent schools</A> around the world.</>,
    us: OUR_SCHOOLS,
  },
  price: (
    <>
      <P>
        Edsby’s public price is for districts and governments: it <A href={FAQS}>starts at $5 a student each year</A>. The page doesn’t say whether that is in US or Canadian dollars. For private schools with fewer than 2,000 students, the same page says the price for each person is “much higher”, and gives no figure. There are also up-front charges for connecting it to your systems.
      </P>
      <P>So we can’t put the two side by side. This is ours:</P>
      <YearTable keys={['schoolmule', 'schoolmule-monthly']} />
    </>
  ),
  rows: [
    { what: 'Grades', them: 'K to 12', us: OURS.grades },
    { what: 'Student records', them: <>Works <A href={PRIVATE}>“paired with your school’s SIS”</A>, the system you keep them in</>, us: 'Yes, this is where they live' },
    { what: 'Attendance', them: 'Yes', us: OURS.attendance },
    { what: 'Gradebook', them: 'Yes', us: OURS.gradebook },
    { what: 'Report cards', them: <>Yes. It says <A href={FAQS}>it will reproduce your existing report card</A></>, us: OURS.reportCards },
    { what: 'Registration forms', them: 'Forms are an add-on', us: OURS.registration },
    { what: 'Languages', them: <A href={LANGUAGES}>57, French and Arabic included</A>, us: OURS.language },
    { what: 'Phone app', them: 'Yes', us: OURS.app },
    { what: 'Free trial', them: <>Its page says people <A href={FAQS}>can’t sign up and try it by themselves</A></>, us: OURS.trial },
  ],
  chooseThem: [
    'You’re a larger school with someone who looks after your computers.',
    'You already have a student records system and want to keep it.',
    'Your families need screens in French, Arabic or another language.',
    'You need your existing report card copied exactly.',
    'You teach Grades 9 to 12.',
  ],
  chooseUs: [
    'You have under 300 students and no records system yet.',
    'You want to set it up yourself, this week.',
    'You want to see the price first.',
  ],
  moving: (
    <P>
      If you keep your students in a spreadsheet or another system, export them and import the file into SchoolMule. It matches the columns for you, and you can change any of them. Or send us the file and we’ll bring it in.
    </P>
  ),
}

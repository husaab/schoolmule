import type { ReactNode } from 'react'
import { A, Heading, Note, P, StartBox } from '../article/prose'
import { Accent } from '../ui'
import { TO } from './links'
import PrintChecklist from './PrintChecklist'
import type { Guide } from './types'

// The same nine lines as the page that prints (public/guides/
// new-school-records-checklist.pdf), each with why it is there. Change both
// together: docs/marketing/new-school-checklist/README.md.
const MANUAL = 'https://files.ontario.ca/edu-private-schools-policy-procedures-manual-2013-en-2021-11-25.pdf'

const EVERY_STUDENT: [string, ReactNode][] = [
  ['An admission record', <>Legal name, date of birth, address, parents, emergency contacts and allergies. Your five students have to be of compulsory school age, so you need their birth dates to show that you are a school.</>],
  ['What your health unit asks for', <>Ontario’s <A href="https://www.ontario.ca/laws/statute/90i01">school immunization law</A> covers private schools. Parents report vaccines to the health unit, and it can ask you for your list of students. Call yours before you open.</>],
  ['A signed agreement with the family', <>Fees, refunds, photos and trips. Make photos their own yes or no. Keep a copy of any custody order, and note who may pick the child up.</>],
]

const WHOLE_SCHOOL: [string, ReactNode][] = [
  ['Daily attendance', <>Every child, every day, with one written rule for absences and lates. One attendance policy is on <A href={MANUAL}>the Ministry’s list</A> for the first visit.</>],
  ['One page on how you assess students', <>What counts, and how much. Every teacher uses the same page.</>],
  ['One way of reporting to parents', <>Which report card, and the dates it goes home. We wrote <A href={TO.reportCards.href}>a guide to choosing one</A>.</>],
  ['A single, safe place for student records', <>And a list of who can open it. The manual calls this a central office for the secure maintenance of student records. A locked cabinet counts.</>],
]

const CALENDAR: [string, ReactNode][] = [
  ['Fire drills', <>The Fire Code asks for <A href="https://www.ontario.ca/laws/regulation/070213">at least three evacuation drills in the fall term and three in the spring</A>. Write down the date of each.</>],
  ['Your Notice of Intention', <>Filed by September 1, every year. Put next year’s date in the calendar now. <A href={TO.start.href}>How to file the first one</A>.</>],
]

function Ticks({ items }: { items: [string, ReactNode][] }) {
  return (
    <ul className="mt-6 grid gap-5">
      {items.map(([title, why]) => (
        <li key={title} className="grid grid-cols-[1.75rem_1fr] gap-4">
          <span aria-hidden className="mt-1 size-6 rounded-md bg-white ring-2 ring-inset ring-brand/50" />
          <div>
            <p className="text-lg font-semibold text-ink">{title}</p>
            <p className="mt-1 text-lg leading-[1.65] text-slate-700">{why}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function Body() {
  return (
    <>
      <P>
        A new private school in Ontario is usually visited in its first 30 days. Much of what the Ministry looks for is on paper: attendance, how you mark, how you report, and where the files are. These nine things cover it, and you can do all of them with a binder and a spreadsheet.
      </P>
      <PrintChecklist />

      <Heading id="every-student">For every student</Heading>
      <Ticks items={EVERY_STUDENT} />

      <Heading id="whole-school">For the whole school</Heading>
      <Ticks items={WHOLE_SCHOOL} />

      <Heading id="in-the-calendar">In the calendar</Heading>
      <Ticks items={CALENDAR} />

      <Note title="What isn’t here">
        Staff files, insurance, and your building’s fire and zoning papers. Ask your insurer, your city and a lawyer about those. This is a summary and not legal advice, so check <A href="https://www.ontario.ca/page/private-schools">the Ministry’s private schools page</A> too.
      </Note>

      <StartBox from="guide-checklist" title="Or keep these records in one place.">
        SchoolMule has the student files, attendance, marks and report cards on this list, for JK to Grade 8. <A href="/features/registration">Registration forms go online</A>, and an accepted family becomes a student record. Free for 30 days, with no card.
      </StartBox>
    </>
  )
}

export const checklist: Guide = {
  slug: 'new-school-records-checklist',
  path: '/guides/new-school-records-checklist',
  name: 'Records checklist',
  metaTitle: 'New Private School Checklist for Ontario: Records to Keep',
  description: 'One page to print: the nine records a new Ontario private school needs in its first month, from admission files and attendance to fire drills and reporting.',
  title: <>The records a new school needs <Accent className="text-brand-ink">in its first month</Accent></>,
  headline: 'Records checklist for a new private school in Ontario',
  lead: 'Nine things to have on file before the Ministry’s first visit. Print it and tick them off.',
  checked: 'Checked against the Ministry’s pages on',
  card: TO.checklist.text,
  og: { title: 'The records a new school needs', accent: 'in its first month.', sub: 'A one-page checklist for Ontario private schools.', image: '/marketing/screens/teacher-attendance.jpg' },
  contents: [
    { id: 'every-student', label: 'For every student' },
    { id: 'whole-school', label: 'For the whole school' },
    { id: 'in-the-calendar', label: 'In the calendar' },
  ],
  related: [TO.start, TO.reportCards, TO.newSchools],
  Body,
}

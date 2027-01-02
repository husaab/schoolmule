import type { ReactNode } from 'react'
import { SCHOOL_SIZES, costText, yearlyCosts } from '@/lib/marketing/softwarePrices'
import { A, DataTable, P } from '../article/prose'

// What SchoolMule does, in the words every comparison uses. Only what is
// shipped (docs/research/landing-revamp/notes/feature-verification.md).

export const OURS = {
  grades: 'JK to Grade 12, with Ontario credits and transcripts. No GPA',
  attendance: 'Yes',
  gradebook: 'Yes, with weighted categories',
  reportCards: 'Yes, as PDFs. Skills reports for JK and SK, Grades 1 to 8 with your logo, and Ontario’s secondary layout for Grades 9 to 12',
  registration: 'Yes. Online forms with signatures, and an accepted family becomes student records',
  tuition: 'Shows what is owed and paid, read from QuickBooks Online. No invoices or payments',
  messages: 'Yes, in the app and on the website, with an email when something is new. No text messages',
  timetable: 'Yes, built from your rules or by hand',
  app: 'iPhone and Android, or any browser',
  language: 'English',
  trial: '30 days, no card',
} as const

export const OUR_SCHOOLS = 'Small private schools in Ontario, JK to Grade 12, up to about 300 students.'

export const NOT_SEEN = 'We didn’t see this on the pages we read'

/** One year for each size of school, theirs beside ours. */
export function YearTable({ keys, children }: { keys: string[]; children?: ReactNode }) {
  return (
    <>
      <DataTable
        caption="One year’s published price, in Canadian dollars, for 40, 100 and 200 students"
        head={['One year, in Canadian dollars', ...SCHOOL_SIZES.map((n) => `${n} students`)]}
        rows={yearlyCosts(...keys).map((c) => [c.name, ...SCHOOL_SIZES.map((n) => costText(c, n))])}
      />
      <P className="text-[1rem]">
        Before tax and set-up fees. {children} Other companies’ prices are in <A href="/guides/school-management-software-cost">our cost guide</A>.
      </P>
    </>
  )
}

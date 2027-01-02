// /report-cards: one term's report cards, every student once. Generate,
// view, email the family, download and delete on one page (it replaced the
// separate Generate and View & Download pages, which redirect here). Where the
// school has high school, ?level=high is Grades 9 to 12, by reporting period.
'use client'

import { Suspense } from 'react'
import ReportRoster from '@/components/reports/roster/ReportRoster'
import { HIGH_SCHOOL_REPORT_CARDS, REPORT_CARDS } from '@/components/reports/reportDocs'
import Segmented from '@/components/shared/Segmented'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'

const LEVELS = [{ id: 'k8', label: 'JK to Grade 8' }, { id: 'high', label: 'Grades 9 to 12' }] as const

function ReportCards() {
  const { topGrade } = useSchoolGrades()
  const { get, setParams } = useFilterParams()
  const asked = get('level')
  const level = topGrade && asked === 'high' ? 'high' : 'k8'
  // The terms, grades and filters of one mean nothing in the other.
  const show = (next: string) => setParams({ level: next, term: null, grades: null, status: null, comments: null, q: null })

  return (
    <ReportRoster
      key={level}
      doc={level === 'high' ? HIGH_SCHOOL_REPORT_CARDS : REPORT_CARDS}
      levels={topGrade && <Segmented label="Grades" options={LEVELS} value={level} onChange={show} />}
      // A school that is only a high school opens on its own students.
      onNobody={topGrade && !asked ? () => show('high') : undefined}
    />
  )
}

export default function ReportCardsPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <ReportCards />
    </Suspense>
  )
}

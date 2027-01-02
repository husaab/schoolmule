'use client'

// One class's marks for a reporting period, as the office sees them:
// check, return or lock.

import { Suspense, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import MarkSheetView from '@/components/highSchool/marks/MarkSheetView'
import HeaderBack from '@/components/shell/HeaderBack'
import PageHeader, { PAGE, PAGE_BODY } from '@/components/shell/PageHeader'
import type { MarkSheet } from '@/services/types/highSchool'

function ClassMarks() {
  const { classId } = useParams<{ classId: string }>()
  const periodId = useSearchParams().get('period') ?? ''
  const [sheet, setSheet] = useState<MarkSheet | null>(null)
  return (
    <>
      <PageHeader
        title={sheet ? sheet.class.subject : 'Course marks'}
        meta={sheet ? `${sheet.period.name} · ${sheet.class.teacherName}` : undefined}
        back={<HeaderBack to="/admin-panel/course-marks">Course marks</HeaderBack>}
      />
      <div className={`${PAGE_BODY} max-w-7xl`}>
        {periodId
          ? <MarkSheetView classId={classId} periodId={periodId} onSheet={setSheet} />
          : <p className="py-10 text-center text-sm text-slate-600">Choose the class from its reporting period in Course marks.</p>}
      </div>
    </>
  )
}

export default function ClassMarksPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <Suspense><ClassMarks /></Suspense>
      </main>
    </>
  )
}

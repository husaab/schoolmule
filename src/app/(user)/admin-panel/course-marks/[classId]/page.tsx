'use client'

// One class's marks for a reporting period, as the office sees them:
// check, return or lock.

import { Suspense, useEffect, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import MarkSheetView from '@/components/highSchool/marks/MarkSheetView'
import HeaderBack from '@/components/shell/HeaderBack'
import PageHeader, { PAGE, PAGE_BODY } from '@/components/shell/PageHeader'
import type { MarkSheet } from '@/services/types/highSchool'

function ClassMarks() {
  const { classId } = useParams<{ classId: string }>()
  const periodId = useSearchParams().get('period') ?? ''
  const router = useRouter()
  const [sheet, setSheet] = useState<MarkSheet | null>(null)
  // An address without its period belongs to the list, where the period is chosen.
  useEffect(() => { if (!periodId) router.replace('/admin-panel/course-marks') }, [periodId, router])
  return (
    <>
      <PageHeader
        title={sheet ? sheet.class.subject : 'Course marks'}
        meta={sheet ? `${sheet.period.name} · ${sheet.class.teacherName}` : undefined}
        back={<HeaderBack to="/admin-panel/course-marks">Course marks</HeaderBack>}
      />
      <div className={`${PAGE_BODY} max-w-7xl`}>
        {periodId && <MarkSheetView classId={classId} periodId={periodId} onSheet={setSheet} />}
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

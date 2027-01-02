'use client'
// The class's Grades → Report card marks: the sheet of the reporting period
// being worked on, with the others one press away.

import { useEffect, useState } from 'react'
import Spinner from '@/components/Spinner'
import FilterChips from '@/components/shared/FilterChips'
import { currentPeriod, roleForClass } from '@/lib/courseMarks'
import { todayIso } from '@/lib/paymentRequests'
import { getReportingPeriods } from '@/services/highSchoolService'
import type { ClassPayload } from '@/services/types/class'
import type { ReportingPeriod } from '@/services/types/highSchool'
import MarkSheetView from './MarkSheetView'

interface ClassMarksTabProps {
  classId: string
  classData: ClassPayload
  periodId: string
  onPeriod: (periodId: string) => void
}

export default function ClassMarksTab({ classId, classData, periodId, onPeriod }: ClassMarksTabProps) {
  const [periods, setPeriods] = useState<ReportingPeriod[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    getReportingPeriods().then((list) => { if (live) setPeriods(list) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [])

  if (failed) return <p className="py-10 text-center text-sm text-slate-600">The reporting periods couldn’t be loaded. Reload the page to try again.</p>
  if (!periods) return <div className="flex justify-center py-24"><Spinner size="lg" /></div>
  const mine = periods.filter((p) => roleForClass(p, classData) !== 'none')
  const open = mine.find((p) => p.periodId === periodId) ?? currentPeriod(mine, todayIso())
  if (!open) {
    return <p className="py-10 text-center text-sm text-slate-600">There is no reporting period for this class yet. The office sets them up under Admin Panel, Course marks.</p>
  }
  return (
    <div className="flex flex-col gap-4">
      {mine.length > 1 && <FilterChips label="Reporting period" options={mine.map((p) => ({ value: p.periodId, label: p.name }))} value={open.periodId} onChange={onPeriod} />}
      <MarkSheetView key={open.periodId} classId={classId} periodId={open.periodId} />
    </div>
  )
}

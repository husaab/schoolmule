'use client'

// Course marks: the reporting periods of Grades 9 to 12, and how far every
// class's marks are in the one that is open.

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRightIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import PeriodModal from '@/components/highSchool/marks/PeriodModal'
import { wordsOf } from '@/components/highSchool/words'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import FilterChips from '@/components/shared/FilterChips'
import { Button } from '@/components/shared/modalKit'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD, headerPrimary } from '@/components/shell/PageHeader'
import { useAccess } from '@/hooks/useAccess'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { classHref } from '@/lib/classroomRoutes'
import { STATUS_TONE, countByStatus, currentPeriod, dayWords, periodRoles, roleLabel, statusWords } from '@/lib/courseMarks'
import { todayIso } from '@/lib/paymentRequests'
import { deleteReportingPeriod, getPeriodClasses, getReportingPeriods, makeReportingPeriods } from '@/services/highSchoolService'
import { getTermsBySchool } from '@/services/termService'
import type { ClassWithoutCourse, MarkSheetStatus, PeriodClass, ReportingPeriod } from '@/services/types/highSchool'
import type { TermPayload } from '@/services/types/term'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'
import { termsForGrade } from '@/lib/terms'

const SETTINGS = '/admin-panel/school-settings'
const COURSES = '/admin-panel/courses'
const textLink = 'cursor-pointer font-medium text-accent hover:text-accent-strong'
const iconButton =
  'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:w-9'
const STATUSES: readonly MarkSheetStatus[] = ['open', 'submitted', 'locked']

function CourseMarks() {
  const notify = useNotificationStore((s) => s.showNotification)
  const school = useUserStore((s) => s.user.school)
  const { topGrade } = useSchoolGrades()
  const { can, canOpen } = useAccess()
  const opensSheets = can('high_school_records')
  const filters = useFilterParams()
  const [periods, setPeriods] = useState<ReportingPeriod[] | null>(null)
  const [terms, setTerms] = useState<TermPayload[]>([])
  const [classes, setClasses] = useState<{ periodId: string; rows: PeriodClass[] | null; withoutCourse: ClassWithoutCourse[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [modal, setModal] = useState<{ period: ReportingPeriod | null } | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  // A period belongs to a term, so the page needs both.
  const load = useCallback(async () => {
    if (!school) return
    try {
      const [list, { data }] = await Promise.all([getReportingPeriods(), getTermsBySchool(school)])
      setPeriods(list)
      setTerms(termsForGrade(data ?? [], '9'))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [school])
  useEffect(() => { if (topGrade) void load() }, [load, topGrade])

  const wanted = filters.get('period')
  const open = useMemo(() => periods?.find((p) => p.periodId === wanted) ?? currentPeriod(periods ?? [], todayIso()), [periods, wanted])
  const openId = open?.periodId
  useEffect(() => {
    if (!openId) return
    let live = true
    getPeriodClasses(openId).then(
      (d) => { if (live) setClasses({ periodId: openId, rows: d.classes, withoutCourse: d.withoutCourse }) },
      () => { if (live) setClasses({ periodId: openId, rows: null, withoutCourse: [] }) },
    )
    return () => { live = false }
  }, [openId, periods])
  const rows = classes?.periodId === openId ? classes?.rows : undefined
  const withoutCourse = rows ? classes!.withoutCourse : []
  const counts = rows ? countByStatus(rows) : null
  const status = STATUSES.find((s) => s === filters.get('status')) ?? ''
  const shown = rows?.filter((c) => !status || c.status === status) ?? []

  const make = async () => {
    setBusy(true)
    try {
      setPeriods(await makeReportingPeriods())
      notify('The reporting periods were made from your terms. Check their dates.', 'success')
    } catch (err) {
      notify(wordsOf(err, "The reporting periods couldn't be made. Try again."), 'error')
    } finally {
      setBusy(false)
    }
  }
  const remove = (p: ReportingPeriod) => setConfirm({
    title: `Delete ${p.name}?`,
    message: 'It can only be deleted while no teacher has entered marks for it.',
    confirmLabel: 'Delete period', tone: 'danger',
    onConfirm: async () => {
      try {
        await deleteReportingPeriod(p.periodId)
        filters.setParams({ period: null })
        await load()
        notify(`${p.name} was deleted.`, 'success')
      } catch (err) {
        notify(wordsOf(err, "It couldn't be deleted. Try again."), 'error')
      }
    },
  })

  const row = (c: PeriodClass) => {
    const inside = (
      <>
        <span className="w-20 shrink-0 font-semibold text-slate-900">{c.code}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-900">{c.subject}</span>
          <span className="block truncate text-sm text-slate-500">{[c.teacherName, `${c.students} student${c.students === 1 ? '' : 's'}`, roleLabel(c.role)].join(' · ')}</span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_TONE[c.status]}`}>{c.returnedNote ? 'Returned' : statusWords(c.status)}</span>
      </>
    )
    return (
      <li key={c.classId} className="border-b border-line">
        {opensSheets ? (
          <Link href={`/admin-panel/course-marks/${c.classId}?period=${openId}`} className="flex min-h-14 items-center gap-3 py-2 transition-colors hover:bg-side focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
            {inside}
            <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          </Link>
        ) : <div className="flex min-h-14 items-center gap-3 py-2">{inside}</div>}
      </li>
    )
  }

  return (
    <>
      <PageHeader
        title="Course marks"
        back={<AdminBackLink />}
        primary={topGrade && periods && periods.length > 0 && (
          <button type="button" onClick={() => setModal({ period: null })} className={headerPrimary}><PlusIcon className="h-4 w-4" aria-hidden /> Add period</button>
        )}
      />
      <div className={`${PAGE_BODY} max-w-6xl`}>
        <p className={PAGE_LEAD}>Teachers submit each class’s marks for a reporting period. Once you lock them they are what report cards print, and a final mark goes on the student’s record with its credit.</p>
        {!topGrade && (
          <p className="text-sm text-slate-600">
            High school grades are off for your school. {canOpen(SETTINGS) ? <Link href={SETTINGS} className={textLink}>Turn them on in School Settings</Link> : 'An administrator can turn them on in School Settings.'}
          </p>
        )}
        {topGrade && !periods && (failed
          ? <p className="text-sm text-slate-600">The reporting periods couldn’t be loaded. <button type="button" onClick={() => void load()} className={textLink}>Try again</button></p>
          : <div className="flex justify-center py-24"><Spinner size="lg" /></div>)}
        {periods?.length === 0 && (
          <div className="py-10 text-center">
            <p className="font-display text-lg font-semibold text-slate-900">No reporting periods this year</p>
            <p className="mx-auto mt-1 max-w-[56ch] text-sm text-slate-500">SchoolMule can make a midterm and a final for each of your terms. You can change their dates after.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button type="button" loading={busy} onClick={() => void make()}>Make them from our terms</Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setModal({ period: null })}>Add one myself</Button>
            </div>
          </div>
        )}
        {periods && open && (
          <>
            <FilterChips label="Reporting period" options={periods.map((p) => ({ value: p.periodId, label: p.name }))} value={open.periodId} onChange={(periodId) => filters.setParams({ period: periodId, status: null })} />
            <div className="mt-4 flex flex-wrap items-start gap-x-4 gap-y-1 border-b border-line pb-3">
              <div className="min-w-0 flex-1 basis-64 text-sm text-slate-600">
                <p>{dayWords(open.startsOn)} to {dayWords(open.endsOn)}. Report cards go home {dayWords(open.issuedOn)}.</p>
                <p>{periodRoles(open)}</p>
              </div>
              <span className="flex">
                <button type="button" title="Edit" aria-label={`Edit ${open.name}`} onClick={() => setModal({ period: open })} className={iconButton}><PencilSquareIcon className="h-4 w-4" aria-hidden /></button>
                <button type="button" title="Delete" aria-label={`Delete ${open.name}`} onClick={() => remove(open)} className={iconButton}><TrashIcon className="h-4 w-4" aria-hidden /></button>
              </span>
            </div>
            {rows === undefined && <div className="flex justify-center py-16"><Spinner size="lg" /></div>}
            {rows === null && <p className="py-10 text-center text-sm text-slate-600">The classes couldn’t be loaded. Reload the page to try again.</p>}
            {rows?.length === 0 && (
              <p className="py-10 text-center text-sm text-slate-600">No class is reported in this period. A class is once it has a course. {canOpen(COURSES) && <Link href={COURSES} className={textLink}>Open Courses</Link>}</p>
            )}
            {rows && rows.length > 0 && counts && (
              <>
                <FilterChips
                  label="Status"
                  className="mt-4"
                  options={[{ value: '', label: 'All', count: rows.length }, ...STATUSES.map((s) => ({ value: s, label: statusWords(s), count: counts[s] }))]}
                  value={status}
                  onChange={(value) => filters.setParams({ status: value || null })}
                />
                <ul className="mt-2">{shown.map(row)}</ul>
                {shown.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No class is {statusWords(status as MarkSheetStatus).toLowerCase()} here.</p>}
              </>
            )}
            {withoutCourse.length > 0 && (
              <section aria-labelledby="without-course" className="mt-8">
                <h2 id="without-course" className="font-display text-base font-semibold text-slate-900">Classes with no course</h2>
                <p className="mt-0.5 text-sm text-slate-600">They report no marks. If one should, open it and choose its course.</p>
                <ul className="mt-2">
                  {withoutCourse.map((c) => (
                    <li key={c.classId} className="border-b border-line">
                      <Link href={classHref(c.classId, 'settings')} className="flex min-h-14 items-center gap-3 py-2 transition-colors hover:bg-side focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-900">Grade {c.grade} {c.subject}</span>
                          <span className="block truncate text-sm text-slate-500">{c.teacherName}</span>
                        </span>
                        <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
      <PeriodModal
        isOpen={modal !== null}
        period={modal?.period ?? null}
        terms={terms}
        onClose={() => setModal(null)}
        onSaved={(saved, done) => { setModal(null); notify(done, 'success'); filters.setParams({ period: saved.periodId }); void load() }}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}

export default function CourseMarksPage() {
  const yearId = useSchoolYearStore((s) => s.selectedYearId)
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <Suspense><CourseMarks key={yearId ?? 'current'} /></Suspense>
      </main>
    </>
  )
}

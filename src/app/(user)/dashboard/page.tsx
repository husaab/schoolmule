'use client'

// Schedule-first dashboard, then the numbers, then the term.
//
// The day ribbon leads because the first question at 8:40 AM is "where am I
// supposed to be". A teacher then sees what needs them (NeedsYou), an admin four
// clickable tiles, then academics sit beside
// attendance in the main column — a principal is judged on both, so the page
// no longer charts one and reduces the other to a single figure. The right
// rail holds what is coming (this week), the AI briefing, and the staff
// directory.
//
// Analytics loads after the summary and attendance requests, keyed on the
// active term id (resolved here — useUserStore only knows the term's name),
// and every analytics card owns its own loading/empty/error state so an
// analytics failure never takes the rest of the page down.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { format } from 'date-fns'
import Navbar from '../../../components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import { useUserStore } from '@/store/useUserStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useMyScheduleStore } from '@/store/useMyScheduleStore'
import { useSchoolScheduleStore } from '@/store/useSchoolScheduleStore'
import { getSchoolName, userSchoolName } from '@/lib/schoolUtils'
import { getDashboardSummary, getAttendanceTrend } from '@/services/dashboardService'
import { DashboardSummaryData, AttendanceTrendPoint } from '@/services/types/dashboard'
import { getPaySchedule } from '@/services/teacherAttendanceService'
import { useStaffCheckInStore } from '@/store/useStaffCheckInStore'
import { useImpersonationStore } from '@/store/useImpersonationStore'
import { shouldPromptCheckIn } from '@/lib/staffCheckIn'
import CheckInCard from '@/components/staffCheckIn/CheckInCard'
import {
  useAnalyticsOverview,
  useAnalyticsSnapshot,
  useAnalyticsClassesHealth,
} from '@/components/analytics/useAnalyticsData'
import Spinner from '@/components/Spinner'
import Card from '@/components/ui/Card'
import CheckInModal from '@/components/teacherAttendance/CheckInModal'
import DayRibbon from '@/components/schedulePlanner/DayRibbon'
import SchoolDayPanel from '@/components/schedulePlanner/SchoolDayPanel'
import StaffList from '@/components/staff/StaffList'
import DailyBriefing from '@/components/dashboard/DailyBriefing'
import NeedsYou from '@/components/dashboard/NeedsYou'
import HeadlineTiles from '@/components/dashboard/HeadlineTiles'
import AcademicsPanel from '@/components/dashboard/AcademicsPanel'
import MyClassesPanel from '@/components/dashboard/MyClassesPanel'
import AttendanceCard from '@/components/dashboard/AttendanceCard'
import ThisWeekCard from '@/components/dashboard/ThisWeekCard'
import AnnouncementsRailCard from '@/components/dashboard/AnnouncementsRailCard'
import { useDashboardTerms } from '@/components/dashboard/useDashboardTerms'
import Segmented from '@/components/shared/Segmented'
import { activeTermFor } from '@/lib/terms'
import { useAccess } from '@/hooks/useAccess'
import { isTeachingStaff } from '@/lib/permissions'
import {
  BookOpenIcon,
  ClipboardDocumentCheckIcon,
  ChartBarIcon,
  ChevronDownIcon,
  UsersIcon,
} from '@heroicons/react/24/outline'
import PageHeader, { PAGE_BODY, headerButton, headerPrimary } from '@/components/shell/PageHeader'

/** Time-of-day greeting — the dashboard is opened at a specific moment. */
const greetingFor = (date: Date): string => {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

const DashboardPage: React.FC = () => {
  const user = useUserStore((state) => state.user)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  // An admin gets the whole school; teaching staff (teachers, and an admin
  // who also teaches) get their own day and classes. An admin who teaches
  // gets both, their own first.
  const isAdmin = user.role === 'ADMIN'
  const teaches = isTeachingStaff(user)
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const today = format(new Date(), 'yyyy-MM-dd')
  const [trend, setTrend] = useState<AttendanceTrendPoint[]>([])
  const [daysWindow, setDaysWindow] = useState<number>(7)
  const [showCheckIn, setShowCheckIn] = useState(false)
  const [checkInPayDate, setCheckInPayDate] = useState<string | null>(null)
  const [staffOpen, setStaffOpen] = useState(false)
  // Already loaded by the day ribbon; read it so the briefing can flag a
  // school that has never published a timetable.
  const mySchedule = useMyScheduleStore((s) => s.data)
  // An admin's dashboard loads the whole school's (SchoolDayPanel).
  const schoolSchedule = useSchoolScheduleStore((s) => s.data)

  // Check-in: the store reads today once for the prompt and the bar below the
  // greeting. The prompt opens on a work day before they've checked in, and
  // only where a tap would be taken (the school Wi-Fi, a day the Wi-Fi isn't
  // needed, or a school that doesn't check).
  const loadCheckIn = useStaffCheckInStore((s) => s.load)
  const previewing = useImpersonationStore((s) => !!s.session)
  useEffect(() => {
    if (!user.id || (user.role !== 'ADMIN' && user.role !== 'TEACHER') || previewing) return
    loadCheckIn(user.id, true).then((day) => {
      if (!shouldPromptCheckIn(day)) return
      setShowCheckIn(true)
      // One quiet line in the prompt: which pay day today counts toward.
      getPaySchedule()
        .then((pay) => setCheckInPayDate(pay.data.currentPeriod?.payDate ?? null))
        .catch(() => setCheckInPayDate(null))
    })
  }, [user.id, user.role, previewing, loadCheckIn])

  // The summary gates the page; the trend does not. They are separate effects
  // so that changing the attendance window re-fetches only the chart and never
  // flips the page back to its spinner (which would also reset every analytics
  // request below, since those key off the summary being on screen).
  useEffect(() => {
    if (!user.school) return
    let cancelled = false
    setLoading(true)
    getDashboardSummary(user.school, user.activeTerm!, today)
      .then((res) => {
        if (!cancelled) setSummary(res.data)
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setError('Failed to load dashboard data')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user.school, user.activeTerm, today, selectedYearId]) // refetch when the selected school year changes

  useEffect(() => {
    if (!user.school) return
    let cancelled = false
    getAttendanceTrend(user.school, daysWindow, today)
      .then((res) => {
        if (!cancelled) setTrend(res.data)
      })
      .catch((err) => {
        // The chart shows its empty state; the rest of the page is unaffected.
        console.error(err)
        if (!cancelled) setTrend([])
      })
    return () => {
      cancelled = true
    }
  }, [user.school, daysWindow, today, selectedYearId])

  // The admin layout (the school's day, school-wide tiles) follows the base
  // role; what is in it follows the permissions. Without `analytics` the
  // grades parts go: no Average grade tile, no Academics panel, no analytics
  // requests, no grade line in the briefing.
  const access = useAccess()
  const hasAnalytics = access.can('analytics')

  // ── Analytics: one request per endpoint per term, started only once the
  //    summary is on screen. Teachers get their own classes (server-scoped,
  //    so not an analytics permission) plus the student snapshot for
  //    check-ins; admins get the school overview compared against the
  //    previous term. The overview and the snapshot need `analytics`.
  //    Where the high school has terms of its own, a teacher's classes come
  //    from both, and the school overview is for one of them at a time.
  const { now, loading: termsLoading } = useDashboardTerms(user.school, selectedYearId)
  const [mainId, highId] = [summary ? now[0]?.term.termId ?? null : null, summary ? now[1]?.term.termId ?? null : null]
  // Always their own classes, even for someone who sees every class.
  const classesHealth = useAnalyticsClassesHealth(teaches ? mainId : null, { mine: true, also: highId })
  const snapshot = useAnalyticsSnapshot(teaches && hasAnalytics ? mainId : null, highId)
  // The overview's term: the one picked, else the one a teacher's first class is in.
  const [pickedTermId, setPickedTermId] = useState<string | null>(null)
  const firstClassTermId = isAdmin ? null : classesHealth.data?.classes[0]?.termId
  const shown = now.find((n) => n.term.termId === pickedTermId) ?? now.find((n) => n.term.termId === firstClassTermId) ?? now[0]
  const termId = summary && shown ? shown.term.termId : null
  const overview = useAnalyticsOverview(hasAnalytics ? termId : null, isAdmin ? (shown?.previous?.termId ?? null) : null)
  const analyticsPending = termsLoading || (now.length > 0 && !termId)

  if (loading) {
    return (
      <>
        <Navbar />
        <Sidebar />
        <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
          <div className="flex items-center justify-center h-[calc(100dvh-3.5rem)] lg:h-dvh">
            <Spinner />
          </div>
        </main>
      </>
    )
  }

  if (error || !summary) {
    return (
      <>
        <Navbar />
        <Sidebar />
        <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
          <div className="flex items-center justify-center h-[calc(100dvh-3.5rem)] lg:h-dvh">
            <div className="text-center">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <ChartBarIcon className="w-8 h-8 text-red-500" />
              </div>
              <p className="text-slate-600">{error || 'No data available'}</p>
            </div>
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title={`${greetingFor(new Date())}, ${user.username}`}
          meta={format(new Date(), 'EEEE, MMMM d')}
          actions={access.canOpen('/classes') && <Link href="/classes" className={headerButton}><BookOpenIcon className="h-4 w-4" /> Enter grades</Link>}
          primary={access.canOpen('/attendance/general') && <Link href="/attendance/general" className={headerPrimary}><ClipboardDocumentCheckIcon className="h-4 w-4" /> Take attendance</Link>}
        />
        <div className={PAGE_BODY}>
          {user.id && (user.role === 'ADMIN' || user.role === 'TEACHER') && (
            <div className="mb-5 empty:hidden">
              <CheckInCard userId={user.id} slim />
            </div>
          )}

          {/* Today: the teacher's own day, and who is where across the school */}
          {teaches && <DayRibbon quietWhenClosed={isAdmin} />}
          {isAdmin && <SchoolDayPanel />}

          {isAdmin && (
            <HeadlineTiles
              links={{
                students: access.canOpen('/students'),
                classes: access.canOpen('/classes'),
                attendance: access.canOpen('/attendance/general'),
              }}
              hasAnalytics={hasAnalytics}
              summary={summary}
              today={today}
              termId={termId}
              termName={now.length > 1 ? shown?.term.name : undefined}
              previousTermName={shown?.previous?.name ?? null}
              pending={analyticsPending}
              overview={overview}
            />
          )}

          {/* Main column: academics then attendance. Rail: what's coming,
              the briefing, and the staff directory folded away. */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6 items-start">
            <div className="xl:col-span-2 space-y-4">
              {teaches && <NeedsYou classesHealth={classesHealth} pending={analyticsPending} className="pb-2" />}
              {teaches && (
                <MyClassesPanel
                  classesHealth={classesHealth}
                  snapshot={snapshot}
                  overview={overview}
                  hasAnalytics={hasAnalytics}
                  termId={termId}
                  termName={now.map((n) => n.term.name).join(' and ') || null}
                  studentTermId={(grade) => activeTermFor(now.map((n) => n.term), grade)?.termId ?? termId}
                  pending={analyticsPending}
                  hasTerm={now.length > 0}
                />
              )}
              {isAdmin && hasAnalytics && now.length > 1 && shown && (
                <Segmented
                  label="Grades shown"
                  options={now.map((n) => ({ id: n.term.termId, label: n.term.highSchool ? 'Grades 9 to 12' : 'Up to Grade 8' }))}
                  value={shown.term.termId}
                  onChange={setPickedTermId}
                />
              )}
              {isAdmin && hasAnalytics && (
                <AcademicsPanel
                  overview={overview}
                  termId={termId}
                  termName={shown?.term.name ?? null}
                  previousTermName={shown?.previous?.name ?? null}
                  pending={analyticsPending}
                  hasTerm={now.length > 0}
                />
              )}
              <AttendanceCard
                trend={trend}
                daysWindow={daysWindow}
                onWindowChange={setDaysWindow}
                weekly={summary.weeklyAttendance}
                monthly={summary.monthlyAttendance}
                today={today}
              />
            </div>

            <div className="space-y-4">
              <AnnouncementsRailCard />
              {user.school && (
                <ThisWeekCard school={user.school} showCalendarLink={access.canOpen('/admin-panel/school-calendar')} />
              )}
              {user.school && (
                <DailyBriefing
                  includeGrades={hasAnalytics}
                  summary={summary}
                  trend={trend}
                  schoolName={userSchoolName(user) ?? getSchoolName(user.school)}
                  schoolCode={user.school}
                  today={today}
                  hasPublishedSchedule={Boolean(mySchedule?.schedule ?? schoolSchedule?.schedule)}
                />
              )}
              {/* Staff directory: still here for everyone who needs a colleague's
                  contact details, but folded away so it stops burying the page. */}
              <Card flush>
                <button
                  onClick={() => setStaffOpen((open) => !open)}
                  aria-expanded={staffOpen}
                  className="group flex w-full items-center gap-3 px-5 py-4 text-left cursor-pointer"
                >
                  <UsersIcon className="h-5 w-5 text-slate-400 group-hover:text-cyan-600 transition-colors" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">Staff directory</p>
                    <p className="text-xs text-slate-500">
                      {summary.totalTeachers || 0} staff members and their contact details
                    </p>
                  </div>
                  <ChevronDownIcon
                    className={`h-4 w-4 ml-auto text-slate-400 transition-transform ${staffOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {staffOpen && (
                  <div className="border-t border-slate-200/70 p-5 lg:p-6 max-h-[32rem] overflow-y-auto">
                    <StaffList school={user.school!} showContactInfo showActions compact />
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      </main>
      <CheckInModal isOpen={showCheckIn} onClose={() => setShowCheckIn(false)} payDate={checkInPayDate} />
    </>
  )
}

export default DashboardPage

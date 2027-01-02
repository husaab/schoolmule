'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { UserGroupIcon, AcademicCapIcon, ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline'
import { useUserStore } from '@/store/useUserStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useSelectedChildStore, useVisibleChildren } from '@/store/useSelectedChildStore'
import { getParentSummary, getRecentPublications } from '@/services/parentPortalService'
import { ChildSummary } from '@/services/types/parentPortal'
import ParentPageShell from '@/components/parent/ParentPageShell'
import { headerPrimaryParent } from '@/components/shell/PageHeader'
import FamilyReportModal, { type ReportStart } from '@/components/attendance/reports/FamilyReportModal'
import { useFamilyReports } from '@/hooks/useFamilyReports'
import { useSchoolNotes } from '@/hooks/useSchoolNotes'
import { unreadNotes, unreadWords } from '@/lib/studentNotes'
import ClosedNotice from '@/components/shell/ClosedNotice'
import ParentFilterBar from '@/components/parent/ParentFilterBar'
import ParentEmptyState from '@/components/parent/ParentEmptyState'
import ChildOverviewCard from '@/components/parent/ChildOverviewCard'
import RecentPublicationsFeed from '@/components/parent/RecentPublicationsFeed'
import MessagesCard from '@/components/parent/MessagesCard'
import AnnouncementsCard from '@/components/parent/AnnouncementsCard'
import AiWeeklySummaryCard from '@/components/parent/AiWeeklySummaryCard'
import Spinner from '@/components/Spinner'

const timeGreeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

const formatEventDate = (date: string) => {
  const d = new Date(date.slice(0, 10) + 'T12:00:00')
  return d.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })
}

const ParentDashboardPage: React.FC = () => {
  const user = useUserStore((state) => state.user)
  const visibleChildren = useVisibleChildren()
  const [summaries, setSummaries] = useState<ChildSummary[]>([])
  const [nextEvent, setNextEvent] = useState<{
    title: string
    startDate: string
    category: string
    isSchoolClosed: boolean
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Marks published in the last 7 days, per child, for the "View grades" hint.
  const [recentMarks, setRecentMarks] = useState<Record<string, number>>({})
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId) // refetch when the selected school year changes

  useEffect(() => {
    if (!user.id) return
    // Switching school year refires this; without the guard a slower response
    // for the previous year can land last and overwrite the current one.
    let cancelled = false
    setLoading(true)
    getParentSummary()
      .then((res) => {
        if (cancelled) return
        setSummaries(res.data?.children || [])
        setNextEvent(res.data?.nextEvent || null)
      })
      .catch((err) => {
        if (cancelled) return
        console.error(err)
        setError('Failed to load your overview. Please try again.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user.id, selectedYearId])

  // Informational only — a failure here just leaves the hint without a count.
  useEffect(() => {
    if (!user.id) return
    let cancelled = false
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    getRecentPublications(50)
      .then((res) => {
        if (cancelled) return
        const counts: Record<string, number> = {}
        for (const item of res.data?.items ?? []) {
          if (new Date(item.publishedAt).getTime() >= weekAgo) {
            counts[item.studentId] = (counts[item.studentId] ?? 0) + 1
          }
        }
        setRecentMarks(counts)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [user.id, selectedYearId])

  // Telling the school a child is away, where the school takes reports here.
  const { info: reporting, reload: reloadReports } = useFamilyReports()
  const family = useSelectedChildStore((s) => s.children)
  const [reportStart, setReportStart] = useState<ReportStart | null>(null)

  // What the school wrote to them about a child, until they say they read it.
  const unread = unreadNotes(useSchoolNotes().notes ?? [])

  const visibleIds = new Set(visibleChildren.map((c) => c.studentId))
  const visibleSummaries =
    visibleChildren.length > 0
      ? summaries.filter((s) => visibleIds.has(s.studentId))
      : summaries

  const started = nextEvent !== null && nextEvent.startDate.slice(0, 10) <= new Date().toLocaleDateString('en-CA')

  return (
    <ParentPageShell
      title={`${timeGreeting()}, ${user.username || 'there'}`}
      meta={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
      primary={reporting && visibleChildren.length > 0 && (
        <button type="button" onClick={() => setReportStart({ studentId: visibleChildren.length === 1 ? visibleChildren[0].studentId : undefined })} className={headerPrimaryParent}>
          Report an absence
        </button>
      )}
    >
      {reporting && <FamilyReportModal start={reportStart} info={reporting} family={family} onClose={() => setReportStart(null)} onDone={reloadReports} />}
      <ParentFilterBar />

      {loading && (
        <div className="flex justify-center items-center py-12">
          <Spinner size="lg" />
        </div>
      )}

      {error && (
        <ParentEmptyState icon={UserGroupIcon} title="Something went wrong" message={error} />
      )}

      {!loading && !error && (
        <>
          {/* The next closure or event; under way, it says so. */}
          {nextEvent && (
            <Link href="/parent/calendar" className="mb-5 block rounded-lg transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
              <ClosedNotice>
                {started ? (
                  <><strong className="font-semibold">{nextEvent.isSchoolClosed ? 'School is closed now:' : 'On now:'}</strong> {nextEvent.title}</>
                ) : (
                  <><strong className="font-semibold">{nextEvent.title}</strong>, {formatEventDate(nextEvent.startDate)}{nextEvent.isSchoolClosed && '. School is closed'}</>
                )}
              </ClosedNotice>
            </Link>
          )}

          {unread.length > 0 && (
            <Link href={`/parent/feedback?note=${unread[0].noteId}`} className="mb-5 block rounded-lg transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
              <ClosedNotice Icon={ChatBubbleLeftRightIcon}><strong className="font-semibold">{unreadWords(unread)}.</strong> Read it</ClosedNotice>
            </Link>
          )}

          {/* What's new, across every child */}
          <div className="mb-8 grid grid-cols-1 items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <RecentPublicationsFeed limit={6} />
            <div className="space-y-7">
              <AnnouncementsCard />
              <MessagesCard />
            </div>
          </div>

          {visibleSummaries.length === 0 ? (
            <ParentEmptyState
              icon={AcademicCapIcon}
              title="No Children Linked"
              message="No children are linked to your account yet. Please contact the school office to get set up."
            />
          ) : (
            /*
             * One full-width row per child rather than a grid of cards: with
             * four children a 2-up grid of paired cards ends up four across
             * and unreadable, while a vertical list scales cleanly from one
             * child to many.
             */
            <div className="space-y-8">
              {visibleSummaries.map((summary) => (
                <div key={summary.studentId}>
                  <div className="flex flex-col lg:flex-row gap-5 items-stretch">
                    <div className="lg:w-[380px] flex-shrink-0">
                      <ChildOverviewCard summary={summary} recentMarks={recentMarks[summary.studentId] ?? 0} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <AiWeeklySummaryCard
                        studentId={summary.studentId}
                        childFirstName={summary.name.split(' ')[0]}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </ParentPageShell>
  )
}

export default ParentDashboardPage

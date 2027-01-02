'use client'

// The four figures that carry an admin's page, each a door into the page that
// explains it. A tile only links to a page the user can open, and the average
// needs `analytics` (the office keeps its counts and attendance without it).
// (A teacher's page leads with what needs them instead: NeedsYou.)

import React from 'react'
import StatTile, { toneForRate } from '@/components/ui/StatTile'
import type { DashboardSummaryData } from '@/services/types/dashboard'
import type { OverviewData } from '@/services/types/analytics'
import type { HookState } from '@/components/analytics/useAnalyticsData'
import { areaOf } from '@/components/shell/areas'
import { analyticsHref, attendanceHref } from './dashboardPaths'

interface HeadlineTilesProps {
  /** Which of the tiles' pages the user can open; a tile without one is a plain count. */
  links: { students: boolean; classes: boolean; attendance: boolean }
  /** Holds `analytics`: the average-grade tiles show only then. */
  hasAnalytics: boolean
  summary: DashboardSummaryData
  /** yyyy-MM-dd, for the attendance deep link. */
  today: string
  termId: string | null
  /** Which term the average is for, where two are on. */
  termName?: string
  previousTermName: string | null
  /** True while the term is still being resolved, before analytics can start. */
  pending: boolean
  overview: HookState<OverviewData>
}

// The summary reports 0 when nothing has been recorded, and "nobody came in"
// is never what that means — so a zero rate reads as no data, not as bad.
const rate = (v: number | null | undefined) => (typeof v === 'number' && v > 0 ? `${(v * 100).toFixed(1)}%` : '—')
const rateTone = (v: number | null | undefined) => (typeof v === 'number' && v > 0 ? toneForRate(v) : 'neutral')
// A null average means nothing has been graded yet — never 0. Blank cells
// carry no weight, so a class with no marks has no average rather than 0%.
const score = (v: number | null | undefined) => (typeof v === 'number' ? `${v.toFixed(1)}%` : '—')
const NO_GRADED_WORK = 'No graded work yet'

const HeadlineTiles: React.FC<HeadlineTilesProps> = ({
  links,
  hasAnalytics,
  summary,
  today,
  termId,
  termName,
  previousTermName,
  pending,
  overview,
}) => {
  const schoolAvg = overview.data?.school.stats?.avg ?? null
  // Analytics failing must not blank the tile: fall back to the summary's
  // (cached) average and simply drop the delta. Both are computed from graded
  // work only, so a null here means "nothing graded yet", not a failure.
  const avgShown = overview.error ? (summary.averageStudentGrade ?? null) : schoolAvg
  const diff = overview.data?.termDiff?.school?.avgDiff
  const delta =
    diff != null && previousTermName ? { value: diff, label: `vs ${previousTermName}` } : null

  return (
    <div className={`grid grid-cols-2 gap-3 mb-6 ${hasAnalytics ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
      <StatTile label="Students" area={areaOf('/students')} value={summary.totalStudents || 0} href={links.students ? '/students' : undefined} />
      <StatTile label="Classes" area={areaOf('/classes')} value={summary.totalClasses || 0} href={links.classes ? '/classes' : undefined} />
      <StatTile
        label="Here today"
        area={areaOf('/attendance')}
        value={rate(summary.todaysAttendance)}
        tone={rateTone(summary.todaysAttendance)}
        href={links.attendance ? attendanceHref(today) : undefined}
        sub={`week ${rate(summary.weeklyAttendance)} · month ${rate(summary.monthlyAttendance)}`}
      />
      {hasAnalytics && (
        <StatTile
          label="Average grade"
          area={areaOf('/analytics')}
          value={score(avgShown)}
          href={analyticsHref({ termId })}
          loading={pending || overview.loading}
          delta={delta}
          sub={
            overview.data?.school.stats
              ? `${termName ? `${termName} · ` : ''}median ${overview.data.school.stats.median.toFixed(1)}%`
              : !pending && !overview.loading && avgShown == null
                ? NO_GRADED_WORK
                : undefined
          }
        />
      )}
    </div>
  )
}

export default HeadlineTiles

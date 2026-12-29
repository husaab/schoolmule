'use client'

// The first thing on a teacher's home: what is waiting for them, each line a
// door to where most of it is (lib/needsYou). The classes come from the page's
// classes-health request; the turned-in work from the Classes home's list,
// which only adds a line when it answers.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CheckCircleIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import PageSection, { sectionRow } from '@/components/shell/PageSection'
import type { HookState } from '@/components/analytics/useAnalyticsData'
import { classItemHref } from '@/lib/classroomRoutes'
import { needsYou } from '@/lib/needsYou'
import { getClassCards } from '@/services/classroomService'
import type { ClassesHealthData } from '@/services/types/analytics'
import type { ToReviewRow } from '@/services/types/classroom'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { RowsSkeleton } from './DashboardSkeletons'
import { gradebookHref } from './dashboardPaths'

/** Each kind of work its own colour, so the list reads at a glance. */
const TONE = { review: 'blue', score: 'orange', publish: 'green', missing: 'pink' } as const

interface NeedsYouProps {
  classesHealth: HookState<ClassesHealthData>
  /** The term is still being worked out. */
  pending: boolean
  className?: string
}

export default function NeedsYou({ classesHealth, pending, className }: NeedsYouProps) {
  const year = useSchoolYearStore((s) => s.selectedYearId)
  const [review, setReview] = useState<{ year: string | null; rows: ToReviewRow[] } | null>(null)
  useEffect(() => {
    let cancelled = false
    getClassCards().then(
      (res) => !cancelled && setReview({ year, rows: res.data.toReview }),
      () => !cancelled && setReview({ year, rows: [] }),
    )
    return () => {
      cancelled = true
    }
  }, [year])

  const classes = classesHealth.data?.classes
  const rows = useMemo(() => {
    // An admin who also teaches gets the whole school's turned-in work: keep their own classes'.
    const mine = new Set((classes ?? []).map((c) => c.classId))
    return needsYou(classes ?? [], (review?.year === year ? review.rows : []).filter((r) => mine.has(r.classId)))
  }, [classes, review, year])

  // My classes, below, says what is wrong or missing in those cases.
  if (classesHealth.error || (!pending && !classesHealth.loading && !classes?.length)) return null

  return (
    <PageSection title="Needs you" className={className}>
      {pending || classesHealth.loading || review?.year !== year ? (
        <RowsSkeleton rows={3} bare />
      ) : rows.length === 0 ? (
        <p className="flex items-center gap-2 py-2 text-sm text-slate-600">
          <CheckCircleIcon className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          Nothing is waiting for you.
        </p>
      ) : (
        <ul>
          {rows.map((row) => (
            <li key={row.key}>
              <Link href={row.to.itemId ? classItemHref(row.to.classId, row.to.itemId) : gradebookHref(row.to.classId)} className={sectionRow}>
                <span data-tone={TONE[row.key]} className="grid h-10 min-w-12 shrink-0 place-items-center rounded-xl bg-(--tone-tint) px-2 font-display text-lg font-semibold tabular-nums text-(--tone-ink)">{row.count}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">{row.label}</span>
                  <span className="block truncate text-xs text-slate-500">{row.detail}</span>
                </span>
                <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageSection>
  )
}

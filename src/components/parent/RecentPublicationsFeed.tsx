'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import PageSection, { sectionRow } from '@/components/shell/PageSection'
import { getRecentPublications, markPublicationsSeen } from '@/services/parentPortalService'
import { RecentPublicationItem } from '@/services/types/parentPortal'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useFamilyMark } from '@/hooks/useSchoolGrading'
import { useSelectedChildStore } from '@/store/useSelectedChildStore'
import ChildAvatar from './ChildAvatar'
import { ModifiedChip } from './ModifiedChip'

const formatRelativeDate = (iso: string) => {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  const days = Math.floor((Date.now() - then.getTime()) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return then.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
}

const FeedRow: React.FC<{ item: RecentPublicationItem }> = ({ item }) => {
  const mark = useFamilyMark(useSelectedChildStore((s) => s.children.find((c) => c.studentId === item.studentId)?.grade))
  return (
  <li>
    <Link href="/parent/grades" onClick={() => useSelectedChildStore.getState().selectChild(item.studentId)} className={sectionRow}>
      <ChildAvatar studentId={item.studentId} name={item.childName} size={32} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm text-slate-900 ${item.isNew ? 'font-semibold' : 'font-medium'}`}>{item.assessmentName}</span>
        <span className="block truncate text-xs text-slate-500">
          {item.childName.split(' ')[0]} · {item.subject} · {formatRelativeDate(item.publishedAt)}
        </span>
      </span>
      {item.modified && <ModifiedChip />}
      {item.includesModified && <ModifiedChip text="Includes modified" />}
      {item.isNew && <span className="text-xs font-medium text-amber-800">New</span>}
      <span className="shrink-0 font-display text-base font-semibold tabular-nums text-slate-900">{mark(item.pct)}</span>
    </Link>
  </li>
  )
}

/**
 * "New grades": the first thing on the parent home.
 *
 * Self-fetching so the dashboard doesn't have to thread its state through,
 * and it marks everything seen once per load: the NEW badges are there to
 * catch the eye on arrival, not to be dismissed one at a time.
 */
const RecentPublicationsFeed: React.FC<{ limit?: number }> = ({ limit = 8 }) => {
  const [items, setItems] = useState<RecentPublicationItem[]>([])
  const [newCount, setNewCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  // Guards the seen POST against React 19's dev double-invoke. Keyed by the
  // fetch it belongs to rather than a plain boolean, so switching school year
  // (which refetches a different set of marks) can still clear those badges.
  const markedSeenFor = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const fetchKey = `${selectedYearId ?? 'none'}:${limit}`
    setLoading(true)
    setError(null)

    getRecentPublications(limit)
      .then((res) => {
        if (cancelled) return
        setItems(res.data?.items ?? [])
        setNewCount(res.data?.newCount ?? 0)

        // The seen mark is one timestamp per parent, not per year: browsing a
        // past year must not clear this year's NEW badges (and the server
        // refuses writes against a past year for non-admins anyway).
        const { years, selectedYearId: yearId } = useSchoolYearStore.getState()
        const viewingPastYear = years.some((y) => y.schoolYearId === yearId && !y.isActive)

        if (!viewingPastYear && markedSeenFor.current !== fetchKey) {
          markedSeenFor.current = fetchKey
          // Cosmetic — a failure here just means the badges show again.
          markPublicationsSeen().catch(() => {})
        }
      })
      .catch((err) => {
        if (cancelled) return
        console.error(err)
        setError('Could not load recent marks.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [limit, selectedYearId])

  return (
    <PageSection
      title="New grades"
      meta={newCount > 0 ? `${newCount} new` : undefined}
      more={items.length > 0 ? { href: '/parent/grades', label: 'All grades' } : undefined}
    >
      {loading ? (
        <div className="space-y-2 py-1">
          {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}
        </div>
      ) : error ? (
        <p className="py-3 text-sm text-rose-700">{error}</p>
      ) : items.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">No grades yet. They show here as teachers share them.</p>
      ) : (
        <ul>
          {items.map((item) => <FeedRow key={`${item.studentId}-${item.assessmentId}`} item={item} />)}
        </ul>
      )}
    </PageSection>
  )
}

export default RecentPublicationsFeed

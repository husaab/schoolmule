'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import PageSection, { sectionRow } from '@/components/shell/PageSection'
import { listAnnouncements } from '@/services/announcementService'
import type { AnnouncementItem } from '@/services/types/announcement'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { formatListStamp } from '@/components/messaging/formatters'

/**
 * Dashboard card: the latest announcements across every child, unread
 * first. One quiet line when there is nothing yet, not an empty box.
 */
const AnnouncementsCard: React.FC<{ limit?: number }> = ({ limit = 3 }) => {
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const [result, setResult] = useState<{ year: string | null; items: AnnouncementItem[] } | null>(null)

  useEffect(() => {
    let cancelled = false
    listAnnouncements({ limit: 20 })
      .then((res) => {
        if (cancelled) return
        const items = (res.data ?? []).slice().sort((a, b) => Number(!b.read) - Number(!a.read))
        setResult({ year: selectedYearId, items: items.slice(0, limit) })
      })
      .catch(() => !cancelled && setResult({ year: selectedYearId, items: [] }))
    return () => {
      cancelled = true
    }
  }, [selectedYearId, limit])

  const items = result?.items ?? []
  const unread = items.filter((i) => !i.read).length

  return (
    <PageSection title="Announcements" meta={unread > 0 ? `${unread} new` : undefined} more={{ href: '/parent/messages?tab=announcements', label: 'See all' }}>
      {result === null ? (
        <div className="space-y-2 py-1">
          {[0, 1].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}
        </div>
      ) : items.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">Class and school news shows here.</p>
      ) : (
        <ul>
          {items.map((a) => (
            <li key={a.announcementId}>
              <Link href={`/parent/messages?tab=announcements&announcement=${encodeURIComponent(a.announcementId)}`} className={sectionRow}>
                <span className="min-w-0 flex-1">
                  <span className={`line-clamp-2 text-sm text-slate-900 ${a.read ? 'font-medium' : 'font-semibold'}`}>{a.title}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {[a.scopeLabel, a.children?.length === 1 ? a.children[0].name.split(' ')[0] : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-slate-500">{formatListStamp(a.publishedAt)}</span>
                {!a.read && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-600" aria-label="Not read yet" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageSection>
  )
}

export default AnnouncementsCard

'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import PageSection, { sectionRow } from '@/components/shell/PageSection'
import { listConversations } from '@/services/messagingService'
import type { ConversationItem } from '@/services/types/messaging'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { formatListStamp } from '@/components/messaging/formatters'
import ChildAvatar from './ChildAvatar'

/**
 * Dashboard card: the latest conversations across every child, unread
 * first. Quiet when there is nothing to show — a parent who has never
 * messaged gets one line inviting them to, not an empty box.
 */
const MessagesCard: React.FC<{ limit?: number }> = ({ limit = 2 }) => {
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const [result, setResult] = useState<{ year: string | null; items: ConversationItem[] } | null>(null)

  useEffect(() => {
    let cancelled = false
    listConversations({ status: 'open', limit: 20 })
      .then((res) => {
        if (cancelled) return
        const items = (res.data ?? []).sort((a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0))
        setResult({ year: selectedYearId, items: items.slice(0, limit) })
      })
      .catch(() => !cancelled && setResult({ year: selectedYearId, items: [] }))
    return () => {
      cancelled = true
    }
  }, [selectedYearId, limit])

  const items = result?.items ?? []
  const unread = items.reduce((n, c) => n + c.unreadCount, 0)

  return (
    <PageSection title="Messages" meta={unread > 0 ? `${unread} new` : undefined} more={{ href: '/parent/messages', label: 'See all' }}>
      {result === null ? (
        <div className="space-y-2 py-1">
          {[0, 1].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />)}
        </div>
      ) : items.length === 0 ? (
        <p className="py-3 text-sm text-slate-500">
          To ask a teacher something, open{' '}
          <Link href="/parent/grades" className="font-medium text-accent hover:underline">Grades</Link>{' '}
          and choose “Ask the teacher” on any assessment.
        </p>
      ) : (
        <ul>
          {items.map((c) => (
            <li key={c.conversationId}>
              <Link href={`/parent/messages?thread=${encodeURIComponent(c.conversationId)}`} className={sectionRow}>
                <span className="flex shrink-0" title={c.studentName}>
                  <ChildAvatar studentId={c.studentId} name={c.studentName} size={32} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm text-slate-900 ${c.unreadCount > 0 ? 'font-semibold' : 'font-medium'}`}>{c.title}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {c.leadTeacherName ?? c.classSubject}: {c.lastMessage?.deleted ? 'Message removed' : c.lastMessage?.body ?? ''}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-slate-500">{formatListStamp(c.lastMessageAt)}</span>
                {c.unreadCount > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-600" aria-label="Not read yet" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageSection>
  )
}

export default MessagesCard

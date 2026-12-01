'use client'

// Admin oversight: every parent–teacher conversation in the school, with the
// ones waiting on a teacher the longest surfaced first. Opening a thread
// jumps into the staff inbox; posting there announces the admin joined.

import React, { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChatBubbleLeftRightIcon, MagnifyingGlassIcon, PlusIcon, ShieldCheckIcon } from '@heroicons/react/24/outline'
import MessagesTabs, { useMessagesTab } from '@/components/messaging/MessagesTabs'
import AdminAnnouncementsTable from '@/components/announcements/AdminAnnouncementsTable'
import AnnouncementComposerModal from '@/components/announcements/AnnouncementComposerModal'
import { useMessagingStore } from '@/store/useMessagingStore'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import Spinner from '@/components/Spinner'
import StatTile from '@/components/ui/StatTile'
import EmptyState from '@/components/ui/EmptyState'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { listConversations } from '@/services/messagingService'
import type { ConversationItem } from '@/services/types/messaging'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useFilterParams, useDebouncedParam } from '@/hooks/useFilterParams'
import { formatListStamp, isFamilyRole, lastSenderWord, waitingOn } from '@/components/messaging/formatters'
import { replyReminderBadges, type ReplyReminderTone } from '@/lib/replyReminderBadges'

type StatusFilter = 'open' | 'waiting' | 'resolved'
const WAITING_HOURS = 48
// Reply reminders: the teacher was reminded (amber), the office was told
// (orange: escalated, not failed; rose is for failures), the parent was nudged (slate).
const BADGE_TONES: Record<ReplyReminderTone, string> = {
  reminded: 'border-amber-200 bg-amber-50 text-amber-800',
  office: 'border-orange-300 bg-orange-100 text-orange-900',
  nudged: 'border-slate-200 bg-slate-50 text-slate-600',
}

const hoursSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 3_600_000

const STATUS_FILTERS: StatusFilter[] = ['open', 'waiting', 'resolved']
const isStatusFilter = (value: string): value is StatusFilter => (STATUS_FILTERS as string[]).includes(value)

const ConversationsOversight: React.FC = () => {
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  // Filters live in the URL (and the page's filter memory) next to ?tab=.
  // The announcements table uses a-prefixed keys so the two never collide.
  const filters = useFilterParams()
  const { get, setParams } = filters
  // Loading is derived: the result carries the key it was fetched for, so a
  // filter change shows the skeleton without a setState inside the effect.
  const [result, setResult] = useState<{ key: string; items: ConversationItem[] } | null>(null)
  const urlStatus = get('status', 'open')
  const status: StatusFilter = isStatusFilter(urlStatus) ? urlStatus : 'open'
  const teacher = get('teacher')
  const subject = get('subject')
  const [q, setQ] = useDebouncedParam(filters, 'q')

  const fetchKey = `${status}|${selectedYearId ?? ''}`
  useEffect(() => {
    let cancelled = false
    listConversations({ status: status === 'resolved' ? 'resolved' : 'open', limit: 200 })
      .then((res) => {
        if (!cancelled) setResult({ key: fetchKey, items: res.data ?? [] })
      })
      .catch(() => !cancelled && setResult({ key: fetchKey, items: [] }))
    return () => {
      cancelled = true
    }
  }, [status, selectedYearId, fetchKey])
  const loading = result?.key !== fetchKey
  const items = useMemo(() => (result?.key === fetchKey ? result.items : []), [result, fetchKey])

  const teachers = useMemo(() => [...new Set(items.map((i) => i.leadTeacherName).filter(Boolean))].sort() as string[], [items])
  const subjects = useMemo(() => [...new Set(items.map((i) => i.classSubject))].sort(), [items])

  const waitingOnTeacher = (c: ConversationItem) =>
    c.status === 'open' && isFamilyRole(c.lastMessage?.senderRole) && hoursSince(c.lastMessageAt) >= WAITING_HOURS

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return items
      .filter((c) => (status === 'waiting' ? waitingOnTeacher(c) : true))
      .filter((c) => (teacher ? c.leadTeacherName === teacher : true))
      .filter((c) => (subject ? c.classSubject === subject : true))
      .filter((c) =>
        needle
          ? [c.studentName, c.title, c.classSubject, c.leadTeacherName ?? '', c.lastMessage?.senderName ?? '']
              .join(' ')
              .toLowerCase()
              .includes(needle)
          : true,
      )
      .sort((a, b) => Number(waitingOnTeacher(b)) - Number(waitingOnTeacher(a)) || b.lastMessageAt.localeCompare(a.lastMessageAt))
  }, [items, status, teacher, subject, q])

  const waitingCount = items.filter(waitingOnTeacher).length
  const failedCount = items.filter((c) => c.emailFailed).length

  return (
    <>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={status === 'resolved' ? 'Resolved threads' : 'Open threads'} value={items.length} loading={loading} />
        <StatTile label={`Waiting on teacher > ${WAITING_HOURS}h`} value={waitingCount} tone={waitingCount > 0 ? 'warn' : 'neutral'} loading={loading} />
        <StatTile label="Teachers in conversations" value={teachers.length} loading={loading} />
        <StatTile label="Email delivery failures" value={failedCount} tone={failedCount > 0 ? 'bad' : 'neutral'} loading={loading} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setParams({ status: s === 'open' ? null : s })}
            className={`rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
              status === s ? 'bg-cyan-50 border-cyan-200 text-cyan-800 font-medium' : 'border-slate-200 text-slate-500 hover:bg-white'
            }`}
          >
            {s === 'open' ? 'Open' : s === 'waiting' ? `Waiting > ${WAITING_HOURS}h` : 'Resolved'}
          </button>
        ))}
        <SearchableSelect
          size="sm"
          value={teacher}
          onChange={(v) => setParams({ teacher: v })}
          options={teachers.map((t) => ({ value: t, label: t }))}
          allLabel="All teachers"
          ariaLabel="Filter by teacher"
          searchPlaceholder="Search teachers…"
        />
        <SearchableSelect
          size="sm"
          value={subject}
          onChange={(v) => setParams({ subject: v })}
          options={subjects.map((s) => ({ value: s, label: s }))}
          allLabel="All subjects"
          ariaLabel="Filter by subject"
          searchPlaceholder="Search subjects…"
        />
        <label className="relative ml-auto block w-full sm:w-72">
          <span className="sr-only">Search</span>
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search student, parent, teacher…"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-200"
          />
        </label>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="md" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={ChatBubbleLeftRightIcon} title="No conversations match" description="Try another filter, or wait for the first parent to write in." />
        ) : (
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Conversation</th>
                <th className="px-4 py-2.5 font-medium">Teacher</th>
                <th className="px-4 py-2.5 font-medium">Last message</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => {
                const waiting = waitingOnTeacher(c)
                // Who an open thread is waiting on, worked out once for the row.
                const waitingOnWho = !waiting && c.status === 'open' ? waitingOn(c.lastMessage, c.includesStudent) : null
                return (
                  <tr key={c.conversationId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {c.studentName} · {c.title}
                      </p>
                      <p className="text-xs text-slate-400">
                        {c.classSubject}
                        {c.classworkItemId ? ' · about an assignment' : c.includesStudent ? ' · student message' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {/* A student can write to any of their teachers (a co-teacher, the homeroom teacher, a teaching
                          admin): the server names who the thread is addressed to. Until it does (an older server),
                          the class's lead teacher is shown and labelled as such. */}
                      {c.addresseeName ?? c.leadTeacherName ?? '—'}
                      {!c.addresseeName && c.includesStudent && c.classId && c.leadTeacherName && (
                        <p className="text-xs text-slate-400">Class lead</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-700">
                        {c.lastMessage ? `${lastSenderWord(c.lastMessage.senderRole)} · ${formatListStamp(c.lastMessageAt)}` : '—'}
                      </p>
                      {waiting && <p className="text-xs text-amber-700">Waiting on teacher · {Math.floor(hoursSince(c.lastMessageAt))}h</p>}
                      {waitingOnWho !== null && <p className="text-xs text-slate-400">Waiting on {waitingOnWho}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex flex-wrap gap-1">
                        <span
                          className={`rounded-full border px-2 py-px text-[10px] font-medium ${
                            c.status === 'resolved'
                              ? 'border-slate-200 bg-slate-50 text-slate-600'
                              : waiting
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {c.status === 'resolved' ? 'Resolved' : waiting ? 'Needs reply' : 'Open'}
                        </span>
                        {c.emailFailed && (
                          <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-px text-[10px] font-medium text-rose-700">Email failed</span>
                        )}
                        {replyReminderBadges(c.replyReminders).map((b) => (
                          <span key={b.key} className={`rounded-full border px-2 py-px text-[10px] font-medium ${BADGE_TONES[b.key]}`}>
                            {b.label}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/messages?thread=${encodeURIComponent(c.conversationId)}`} className="text-xs font-medium text-cyan-700 hover:text-cyan-900">
                        Open
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

// Shell: header, the Conversations | Announcements tabs, and the New
// announcement button on the announcements side.
const AdminMessagesBody: React.FC = () => {
  const summary = useMessagingStore((s) => s.summary)
  const [tab, setTab] = useMessagesTab('conversations')
  const [composing, setComposing] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <MessagesTabs
          tone="staff"
          active={tab}
          onChange={setTab}
          counts={{ conversations: summary.attentionConversations, announcements: summary.unreadAnnouncements }}
        />
        {tab === 'announcements' && (
          <button
            type="button"
            onClick={() => setComposing(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2 text-sm font-medium text-white shadow-sm hover:from-cyan-600 hover:to-teal-600 cursor-pointer"
          >
            <PlusIcon className="h-4 w-4" /> New announcement
          </button>
        )}
      </div>
      {tab === 'announcements' ? <AdminAnnouncementsTable refreshKey={refreshKey} /> : <ConversationsOversight />}
      <AnnouncementComposerModal
        isOpen={composing}
        onClose={() => setComposing(false)}
        tone="staff"
        mode="create"
        onSaved={() => {
          setComposing(false)
          setRefreshKey((n) => n + 1)
        }}
      />
    </>
  )
}

const AdminMessagesPage: React.FC = () => (
  <>
    <Navbar />
    <Sidebar />
    <main className="lg:ml-72 pt-20 min-h-screen bg-slate-50">
      <div className="p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
        <AdminBackLink className="-mb-1" />
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ShieldCheckIcon className="h-7 w-7 text-cyan-600" /> All Messages
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Every conversation and every announcement in the school. You can read and step into any thread; you can edit or remove any announcement.
          </p>
        </div>
        <Suspense fallback={<div className="h-[520px] rounded-2xl border border-slate-200/70 bg-white" />}>
          <AdminMessagesBody />
        </Suspense>
      </div>
    </main>
  </>
)


export default AdminMessagesPage

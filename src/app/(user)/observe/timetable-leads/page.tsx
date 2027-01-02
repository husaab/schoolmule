// src/app/(user)/observe/timetable-leads/page.tsx
'use client'
// Who used the free timetable generator: each workspace's contact, how far they got, and whether
// they asked to move to SchoolMule or for more timetables. Newest first. Import brings a workspace
// into a school's Schedule Planner. A workspace's setup is never shown here.

import { useMemo, useState } from 'react'
import { useObserveQuery } from '@/hooks/useObserveQuery'
import { LEAD_FILTERS, leadsShown, templateLabel, type LeadFilter } from '@/lib/observeTimetableLeads'
import { listTimetableWorkspaces } from '@/services/observeTimetableService'
import type { TimetableLead } from '@/services/types/observeTimetable'
import DataTable, { Column } from '@/components/observe/DataTable'
import Panel from '@/components/observe/Panel'
import StateBlock from '@/components/observe/StateBlock'
import { fmtDateTime, timeAgo } from '@/components/observe/format'
import ImportWorkspaceModal from '@/components/observe/timetable/ImportWorkspaceModal'

const time = (iso: string | null) => (iso ? new Date(iso).getTime() : 0)
const when = (iso: string | null) =>
  iso ? <span className="whitespace-nowrap tabular-nums text-slate-300" title={fmtDateTime(iso)}>{timeAgo(iso)}</span> : <span className="text-slate-600">-</span>

const chip = (on: boolean) =>
  `rounded-[10px] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
    on ? 'bg-cyan-400/15 text-cyan-300 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.35)]' : 'text-slate-400 hover:text-slate-200'
  }`

export default function TimetableLeadsPage() {
  const { data, error, loading, refetch } = useObserveQuery(() => listTimetableWorkspaces())
  const [filter, setFilter] = useState<LeadFilter>('all')
  const [importing, setImporting] = useState<TimetableLead | null>(null)

  const rows = useMemo(() => leadsShown(data ?? [], filter), [data, filter])

  const columns: Column<TimetableLead>[] = [
    { key: 'org', header: 'Organization', sortValue: (l) => l.orgName ?? '', render: (l) => (
      <div className="min-w-0">
        <p className="truncate text-slate-100">{l.orgName || '-'}</p>
        <p className="truncate text-[11px] text-slate-500">{templateLabel(l.template)}</p>
      </div>
    ) },
    { key: 'contact', header: 'Contact', sortValue: (l) => l.contactName ?? '', render: (l) => (
      <div className="min-w-0">
        <p className="truncate text-slate-200">{l.contactName || '-'}{l.role ? <span className="text-slate-500">, {l.role}</span> : null}</p>
        <p className="truncate text-[11px] text-slate-500">{l.email || '-'}</p>
      </div>
    ) },
    { key: 'runs', header: 'Runs used', align: 'right', sortValue: (l) => l.runsUsed, render: (l) => <span className="tabular-nums text-slate-300">{l.runsUsed}</span> },
    { key: 'schedules', header: 'Timetables', align: 'right', sortValue: (l) => l.scheduleCount, render: (l) => <span className="tabular-nums text-slate-300">{l.scheduleCount}</span> },
    { key: 'consent', header: 'Emails OK', sortValue: (l) => (l.marketingConsent ? 1 : 0), render: (l) => (
      <span className={l.marketingConsent ? 'text-emerald-300' : 'text-slate-500'}>{l.marketingConsent ? 'Yes' : 'No'}</span>
    ) },
    { key: 'move', header: 'Asked to move', sortValue: (l) => time(l.moveRequestedAt), render: (l) => when(l.moveRequestedAt) },
    { key: 'more', header: 'Wants more', sortValue: (l) => time(l.wantMoreAt), render: (l) => when(l.wantMoreAt) },
    { key: 'created', header: 'Started', sortValue: (l) => time(l.createdAt), render: (l) => when(l.createdAt) },
    { key: 'active', header: 'Last active', sortValue: (l) => time(l.lastActiveAt), render: (l) => when(l.lastActiveAt) },
    { key: 'import', header: '', render: (l) => (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setImporting(l)
        }}
        className="rounded-lg border border-white/[0.08] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:text-cyan-200 cursor-pointer"
      >
        Import
      </button>
    ) },
  ]

  if (error && !data) return <StateBlock kind="error" message={error} onRetry={refetch} />

  return (
    <div className="space-y-4">
      <Panel
        title="Timetable leads"
        subtitle="Everyone who saved a workspace on the free timetable generator, newest first."
        actions={(
          <div role="group" aria-label="Show" className="flex items-center rounded-xl border border-white/[0.06] bg-white/[0.04] p-0.5">
            {LEAD_FILTERS.map((f) => (
              <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className={chip(filter === f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        )}
      >
        {loading && !data ? <StateBlock kind="loading" /> : (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(l) => l.id}
            empty={(data ?? []).length === 0 ? 'No one has saved a workspace yet' : 'No one matches'}
          />
        )}
      </Panel>
      <ImportWorkspaceModal lead={importing} onClose={() => setImporting(null)} onImported={refetch} />
    </div>
  )
}

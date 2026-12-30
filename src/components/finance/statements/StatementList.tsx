'use client'

// The review list: every family with what its statement says, who it goes
// to, and anything to look at first. A tick sends it; a family that can't be
// sent (no email, not linked, nothing to show) has no tick and says why.

import React from 'react'
import Link from 'next/link'
import { ArrowPathIcon, DocumentTextIcon } from '@heroicons/react/24/outline'
import FilterChips from '@/components/shared/FilterChips'
import SearchField from '@/components/shared/SearchField'
import { FILTERS, filterCounts, money, type StatementFilter } from '@/lib/tuitionStatements'
import type { StatementRow, StatementTotals } from '@/services/types/tuitionStatements'
import { FlagTag, StatusAmount, card, linkButton } from './statementsUi'

interface StatementListProps {
  rows: StatementRow[]
  visible: StatementRow[]
  totals: StatementTotals
  filter: StatementFilter
  onFilter: (f: StatementFilter) => void
  query: string
  onQuery: (q: string) => void
  selected: Set<string>
  onToggle: (familyId: string) => void
  onSelectAll: () => void
  onSelectNone: () => void
  onPreview: (familyId: string) => void
  /** Families whose numbers changed since the last review (a STALE send). */
  changed: Set<string>
  loading: boolean
}

export default function StatementList({
  rows, visible, totals, filter, onFilter, query, onQuery, selected, onToggle, onSelectAll, onSelectNone, onPreview, changed, loading,
}: StatementListProps) {
  const counts = filterCounts(rows)
  const visibleSendable = visible.filter((r) => r.sendable)
  const allOn = visibleSendable.length > 0 && visibleSendable.every((r) => selected.has(r.familyId))

  return (
    <section className={card} aria-label="Families">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-t-2xl border-b border-line bg-line sm:grid-cols-4">
        <Total label="Families" value={String(totals.families)} />
        <Total label="Total owing" value={money(totals.totalOwing)} sub={`${totals.owingCount} ${totals.owingCount === 1 ? 'family' : 'families'}`} />
        <Total label="Paid in full" value={String(totals.paidCount)} sub={totals.creditCount ? `${totals.creditCount} with a credit` : undefined} />
        <Total label="Need attention" value={String(totals.attentionCount)} tone={totals.attentionCount ? 'warn' : undefined} />
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
        <FilterChips
          label="Show"
          value={filter}
          onChange={(v) => onFilter(v as StatementFilter)}
          options={FILTERS.map((f) => ({ value: f.id, label: f.label, count: counts[f.id] }))}
        />
        <SearchField label="Search families, students or emails" value={query} onChange={onQuery} className="min-w-52 flex-1 sm:max-w-xs" />
        <div className="ml-auto flex items-center gap-3 text-sm">
          <button type="button" className={linkButton} onClick={onSelectAll} disabled={visibleSendable.length === 0 || allOn}>Select all</button>
          <button type="button" className={linkButton} onClick={onSelectNone} disabled={selected.size === 0}>Select none</button>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <div className="space-y-2 p-5" aria-busy="true">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}
        </div>
      ) : visible.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">
          {rows.length === 0 ? 'No families in this school year yet.' : 'No families match.'}
        </p>
      ) : (
        <ul className={`divide-y divide-line ${loading ? 'opacity-60' : ''}`}>
          {visible.map((r) => (
            <li key={r.familyId} className="flex items-start gap-3 px-4 py-3 sm:px-5">
              <input
                type="checkbox"
                aria-label={`Send ${r.name}'s statement`}
                className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-accent focus:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
                checked={r.sendable && selected.has(r.familyId)}
                disabled={!r.sendable}
                onChange={() => onToggle(r.familyId)}
              />
              <button type="button" onClick={() => onPreview(r.familyId)} className="min-w-0 flex-1 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium text-slate-900">{r.name}</span>
                  {r.isSubsidy && <span className="rounded-md bg-cyan-50 px-1.5 py-0.5 text-xs font-medium text-cyan-700 ring-1 ring-inset ring-cyan-200/60">Subsidy</span>}
                  {changed.has(r.familyId) && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-inset ring-violet-200/70">
                      <ArrowPathIcon className="h-3 w-3" aria-hidden /> Updated
                    </span>
                  )}
                </span>
                {r.students.length > 0 && (
                  <span className="mt-0.5 block truncate text-sm text-slate-500">
                    {r.students.map((s) => (s.grade ? `${s.name} (${s.grade})` : s.name)).join(', ')}
                  </span>
                )}
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {r.recipients.length ? r.recipients.join(', ') : 'No email address'}
                </span>
                {r.flags.length > 0 && (
                  <span className="mt-1.5 flex flex-wrap gap-1">
                    {r.flags.map((f) => <FlagTag key={f.code} flag={f} />)}
                  </span>
                )}
              </button>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <StatusAmount status={r.status} owing={r.owing} credit={r.credit} included={r.included} earlierUnpaid={r.flags.some((f) => f.code === 'EARLIER_BALANCE')} />
                {r.included ? (
                  <button type="button" onClick={() => onPreview(r.familyId)} className={`${linkButton} inline-flex items-center gap-1`}>
                    <DocumentTextIcon className="h-4 w-4" aria-hidden /> Preview
                  </button>
                ) : r.reason === 'UNLINKED' ? (
                  <Link href={`/finance/tuition?family=${encodeURIComponent(r.familyId)}`} className={linkButton}>Link in Tuition</Link>
                ) : null}
                {r.included && !r.sendable && (
                  <Link href={`/finance/tuition?family=${encodeURIComponent(r.familyId)}`} className={linkButton}>Add an email</Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Total({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'warn' }) {
  return (
    <div className="bg-white px-4 py-3 sm:px-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`font-display text-xl font-semibold tabular-nums ${tone === 'warn' ? 'text-amber-700' : 'text-slate-900'}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  )
}

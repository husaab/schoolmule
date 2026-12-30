'use client'

// The statement's period: a quick pick (This month, Last 4 months, Term 1
// (Sep–Dec), Whole school year…) or any from and to month of the year, and
// whether to add what is still unpaid from earlier in the year.

import React, { useMemo } from 'react'
import { chipClass } from '@/components/shared/FilterChips'
import { selectClass } from '@/components/shared/modalKit'
import { monthLabel, periodLabel, pickFor, quickPicks } from '@/lib/tuitionStatements'
import type { StatementTerm } from '@/services/types/tuitionStatements'

interface PeriodPickerProps {
  months: string[]
  currentMonth: string
  terms: StatementTerm[]
  from: string
  to: string
  includeEarlier: boolean
  onChange: (next: { from: string; to: string; includeEarlier: boolean }) => void
  disabled?: boolean
}

export default function PeriodPicker({ months, currentMonth, terms, from, to, includeEarlier, onChange, disabled }: PeriodPickerProps) {
  const picks = useMemo(() => quickPicks(months, currentMonth, terms), [months, currentMonth, terms])
  const active = pickFor(picks, from, to)
  const hasEarlier = months.indexOf(from) > 0

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Quick periods" className="flex flex-wrap gap-1">
        {picks.map((p) => {
          const on = active?.id === p.id
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onChange({ from: p.from, to: p.to, includeEarlier })}
              className={`${chipClass(on)} ${on ? '' : 'bg-fill'}`}
            >
              {p.label}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1 sm:flex-none">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">From</span>
          <select
            value={from}
            disabled={disabled}
            onChange={(e) => {
              const next = e.target.value
              onChange({ from: next, to: to < next ? next : to, includeEarlier })
            }}
            className={selectClass}
          >
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </label>
        <label className="min-w-40 flex-1 sm:flex-none">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">To</span>
          <select
            value={to}
            disabled={disabled}
            onChange={(e) => {
              const next = e.target.value
              onChange({ from: from > next ? next : from, to: next, includeEarlier })
            }}
            className={selectClass}
          >
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </label>
        <p className="pb-2.5 text-sm text-slate-500">
          Statements for <span className="font-medium text-slate-900">{periodLabel(from, to)}</span>
        </p>
      </div>

      <label className={`flex items-start gap-2.5 ${hasEarlier ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 cursor-pointer rounded border-slate-300 text-accent focus:ring-accent"
          checked={includeEarlier && hasEarlier}
          disabled={disabled || !hasEarlier}
          onChange={(e) => onChange({ from, to, includeEarlier: e.target.checked })}
        />
        <span className="text-sm">
          <span className="font-medium text-slate-900">Include unpaid balances from before {monthLabel(from)}</span>
          <span className="block text-slate-500">
            {hasEarlier
              ? 'Adds one line, "Balance from earlier months", to each statement. Only this school year counts.'
              : `${monthLabel(from)} is the first month of the school year.`}
          </span>
        </span>
      </label>
    </div>
  )
}

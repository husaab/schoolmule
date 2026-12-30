// src/components/observe/schools/ScheduleEditor.tsx
// What a school pays, month by month: a price from its first month, then the
// changes that were agreed, each a new price or nothing. What is billed already
// is shown and can't be touched.
'use client'

import { useId, useRef } from 'react'
import { LockClosedIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { Button, inputClass, selectClass } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import { MAX_TERMS, addMonths, monthChoices, monthName, termsInWords, type DraftTerm } from '@/lib/agreedPlan'
import type { AgreedTerm } from '@/services/types/billing'

const BILLED = [{ id: 'yes', label: 'Price' }, { id: 'no', label: 'Not billed' }] as const

interface ScheduleEditorProps {
  rows: DraftTerm[]
  onChange: (rows: DraftTerm[]) => void
  /** What is wrong, by the id of its row. */
  problems: Record<string, string>
  /** The first month that can still change. */
  first: string
  now: Date
  disabled: boolean
}

export default function ScheduleEditor({ rows, onChange, problems, first, now, disabled }: ScheduleEditorProps) {
  const id = useId()
  const added = useRef(0)
  const change = (row: DraftTerm, patch: Partial<DraftTerm>) => onChange(rows.map((r) => (r === row ? { ...r, ...patch } : r)))
  const add = () => {
    const after = addMonths(rows.reduce((last, row) => (row.from > last ? row.from : last), first), 1)
    onChange([...rows, { id: `new-${++added.current}`, from: after, billed: true, dollars: '' }])
  }
  const choices = monthChoices(now, first)

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {rows.map((row, i) => {
          const field = `${id}-${row.id}`
          if (row.locked) {
            return (
              <li key={row.id} className="flex items-center gap-2 rounded-xl bg-fill px-4 py-3 text-sm text-slate-500">
                <LockClosedIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                From {monthName(row.from)}: {row.billed ? `$${row.dollars} a month` : 'not billed'}
                <span className="ml-auto text-xs">Can’t change</span>
              </li>
            )
          }
          const months = choices.includes(row.from) ? choices : [row.from, ...choices]
          return (
            <li key={row.id} className="space-y-2 rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[10rem] flex-1">
                  <label htmlFor={`${field}-from`} className="mb-1 block text-sm font-medium text-slate-700">{i === 0 ? 'First month' : 'From'}</label>
                  <select id={`${field}-from`} value={row.from} disabled={disabled} onChange={(e) => change(row, { from: e.target.value })} className={selectClass}>
                    {months.map((month) => <option key={month} value={month}>{monthName(month)}</option>)}
                  </select>
                </div>
                {row.billed && (
                  <div className="min-w-[8rem] flex-1">
                    <label htmlFor={`${field}-price`} className="mb-1 block text-sm font-medium text-slate-700">Monthly price, CAD</label>
                    <input id={`${field}-price`} inputMode="decimal" autoComplete="off" placeholder="75" value={row.dollars} disabled={disabled} onChange={(e) => change(row, { dollars: e.target.value })} aria-invalid={Boolean(problems[row.id])} aria-describedby={problems[row.id] ? `${field}-problem` : undefined} className={inputClass} />
                  </div>
                )}
              </div>
              {i > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <Segmented label={`${monthName(row.from)}: price or not billed`} options={BILLED} value={row.billed ? 'yes' : 'no'} onChange={(to) => change(row, { billed: to === 'yes' })} disabled={disabled} />
                  <button type="button" disabled={disabled} onClick={() => onChange(rows.filter((r) => r !== row))} aria-label={`Remove the change from ${monthName(row.from)}`} className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed">
                    <TrashIcon className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              )}
              {problems[row.id] && <p id={`${field}-problem`} className="text-sm text-rose-600">{problems[row.id]}</p>}
            </li>
          )
        })}
      </ul>
      {problems.all && <p className="text-sm text-rose-600">{problems.all}</p>}
      <Button type="button" variant="secondary" disabled={disabled || rows.length >= MAX_TERMS} onClick={add}>
        <PlusIcon className="h-4 w-4" aria-hidden="true" />Add a change
      </Button>
    </div>
  )
}

/** The sentence on the school's own page, as it will be there. */
export function SchoolReads({ terms, now }: { terms: AgreedTerm[] | null; now: Date }) {
  return (
    <div aria-live="polite" className="rounded-xl bg-accent-soft px-4 py-3 text-sm">
      <p className="text-slate-600">The school reads</p>
      <p className="mt-0.5 font-medium text-slate-900">{terms ? termsInWords(terms, now, 'plus HST') : 'Fill in the schedule to see it.'}</p>
    </div>
  )
}

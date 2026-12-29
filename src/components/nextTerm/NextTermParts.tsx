'use client'
// The pieces of "Prepare next term": the questions, a grade's additions, and
// what will happen. The page holds the picks; lib/nextTerm does the working out.

import type { ReactNode } from 'react'
import GroupHeading from '@/components/shared/GroupHeading'
import Segmented from '@/components/shared/Segmented'
import { count, totalRows, type Decision, type GradeBlock, type NextTermTotals } from '@/lib/nextTerm'
import type { NextTermPlan } from '@/services/types/nextTerm'

export const CHECK = 'h-[18px] w-[18px] shrink-0 cursor-pointer rounded border-slate-300 accent-cyan-600'

export function DecisionRow({ decision, changed, onChange }: { decision: Decision; changed: boolean; onChange: (changed: boolean) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3.5">
      <div className="min-w-0 flex-[1_1_16rem] text-sm">
        <p className="font-semibold text-slate-900">{decision.title}</p>
        <p className="text-slate-600">{decision.body}</p>
      </div>
      <Segmented
        label={decision.title}
        options={[{ id: 'keep', label: decision.keepLabel }, { id: 'change', label: decision.changeLabel }]}
        value={changed ? 'change' : 'keep'}
        onChange={(v) => onChange(v === 'change')}
        // On a phone two full names don't fit side by side.
        className="max-sm:h-auto max-sm:w-full max-sm:flex-col max-sm:[&>button]:min-h-10"
      />
    </div>
  )
}

export function NoteRow({ title, body }: { title?: string; body: string }) {
  return (
    <div className="px-4 py-3.5 text-sm">
      {title && <p className="font-semibold text-slate-900">{title}</p>}
      <p className="text-slate-600">{body}</p>
    </div>
  )
}

function TickRow({ on, onFlip, children, end }: { on: boolean; onFlip: (on: boolean) => void; children: ReactNode; end?: ReactNode }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-slate-900">
      <input type="checkbox" checked={on} onChange={(e) => onFlip(e.target.checked)} className={CHECK} />
      <span className="min-w-0 flex-1">{children}</span>
      {end && <span className="shrink-0 text-slate-500 tabular-nums">{end}</span>}
    </label>
  )
}

interface GradeSectionProps {
  block: GradeBlock
  open: boolean
  onToggle: () => void
  off: ReadonlySet<string>
  onFlip: (keys: string[], on: boolean) => void
}

export function GradeSection({ block, open, onToggle, off, onFlip }: GradeSectionProps) {
  const keys = [
    ...block.newClasses.map((c) => c.key),
    ...block.studentGroups.flatMap((g) => g.students.map((s) => s.key)),
    ...block.helpers.map((t) => t.key),
  ]
  const anyOn = keys.some((k) => !off.has(k))
  const flip = (key: string) => (on: boolean) => onFlip([key], on)
  return (
    <section className="border-b border-line">
      <h3>
        <GroupHeading label={<span className="whitespace-nowrap">{block.label}</span>} count={block.summary} collapsed={!open} onToggle={onToggle} className="py-1.5" />
      </h3>
      {open && (
        <div className="space-y-4 pb-5 pt-1">
          {block.newClasses.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-900">New classes</h4>
              {block.newClasses.map((c) => (
                <TickRow key={c.key} on={!off.has(c.key)} onFlip={flip(c.key)} end={count(c.studentCount, 'student')}>
                  <span className="font-medium">{c.subject}</span> <span className="text-slate-500">· {c.teacherName}</span>
                </TickRow>
              ))}
            </div>
          )}
          {block.studentGroups.map((g) => (
            <div key={g.students[0].classIds.join()}>
              <h4 className="text-sm font-semibold text-slate-900">Missing from {g.where}</h4>
              {g.subjects.length > 1 && <p className="text-xs text-slate-500">{g.subjects.join(', ')}</p>}
              <div className="grid gap-x-6 [grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))]">
                {g.students.map((s) => (
                  <TickRow key={s.key} on={!off.has(s.key)} onFlip={flip(s.key)}>{s.name}</TickRow>
                ))}
              </div>
            </div>
          ))}
          {block.helpers.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-slate-900">Co-teachers</h4>
              {block.helpers.map((t) => (
                <TickRow key={t.key} on={!off.has(t.key)} onFlip={flip(t.key)} end={t.where}>{t.name}</TickRow>
              ))}
            </div>
          )}
          {keys.length > 3 && (
            <button type="button" onClick={() => onFlip(keys, !anyOn)} className="cursor-pointer rounded text-sm font-medium text-accent-strong hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              {anyOn ? `Untick all of ${block.label}` : `Tick all of ${block.label}`}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export function WhatHappens({ totals, plan, children }: { totals: NextTermTotals; plan: NextTermPlan; children?: ReactNode }) {
  const rows = totalRows(totals, plan)
  return (
    <aside aria-label="What will happen" className="rounded-2xl bg-side p-5 lg:sticky lg:top-page-bar">
      <h2 className="font-display text-base font-semibold text-slate-900">What will happen</h2>
      {rows.length === 0 && <p className="mt-2 text-sm text-slate-600">Nothing yet.</p>}
      <dl className="mt-3 space-y-2 empty:hidden">
        {rows.map((r) => (
          <div key={r.key} className={`flex flex-row-reverse items-baseline justify-end gap-2.5 text-sm ${r.n ? 'text-slate-900' : 'text-slate-500'}`}>
            <dt>{r.label}</dt>
            <dd className="w-10 shrink-0 text-right font-display text-2xl font-semibold tabular-nums">{r.n}</dd>
          </div>
        ))}
      </dl>
      {children}
    </aside>
  )
}

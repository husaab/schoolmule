'use client'
// "Your timetables" (free page, returning visitors): every timetable this workspace made, to open,
// print, download and share, even with no free ones left. Start a new one, build again from the
// saved setup, or delete the workspace and everything in it.

import { useState } from 'react'
import type { SavedSchedule } from '@/lib/timetable/flow'
import { HOME } from './copy'
import FlowBar, { BTN_PRIMARY, BTN_SECONDARY } from './FlowBar'
import { BODY_FONT } from './check/ui'

export interface YourTimetablesProps {
  schoolName?: string
  runsLeft?: number
  /** Null while the list loads. */
  schedules: SavedSchedule[] | null
  /** The id being opened. */
  opening: string | null
  error?: string | null
  /** The workspace has a setup to build from again. */
  hasSetup: boolean
  onOpen: (id: string) => void
  onNew: () => void
  onEditSetup: () => void
  onDelete: () => Promise<boolean>
}

const dateText = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function YourTimetables({
  schoolName, runsLeft, schedules, opening, error, hasSetup, onOpen, onNew, onEditSetup, onDelete,
}: YourTimetablesProps) {
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const remove = async () => {
    setDeleting(true)
    const done = await onDelete()
    setDeleting(false)
    if (!done) setAsking(false)
  }

  return (
    <div className={`${BODY_FONT} flex flex-col gap-6 text-slate-900`}>
      <FlowBar school={schoolName} runsLeft={runsLeft} />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-[34px]">{HOME.title}</h1>
        <p className="text-base text-slate-600">{HOME.lead(schoolName)}</p>
      </div>

      <section className="flex max-w-3xl flex-col rounded-2xl border border-line bg-white">
        {schedules === null ? (
          <p className="p-5 text-[15px] text-slate-600" role="status">{HOME.loading}</p>
        ) : schedules.length === 0 ? (
          <p className="p-5 text-[15px] text-slate-600">{HOME.none}</p>
        ) : (
          <ul className="divide-y divide-line">
            {schedules.map((s) => {
              const made = s.createdAt ? dateText(s.createdAt) : ''
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{s.title}</span>
                    {made && <span className="text-sm text-slate-500">{HOME.made(made)}</span>}
                  </div>
                  <button type="button" disabled={opening !== null} onClick={() => onOpen(s.id)} className={BTN_SECONDARY}>
                    {opening === s.id ? HOME.opening : HOME.open}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <div aria-live="polite">{error && <p role="alert" className="text-sm text-rose-700">{error}</p>}</div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onNew} className={BTN_PRIMARY}>{HOME.newOne}</button>
        {hasSetup && <button type="button" onClick={onEditSetup} className={BTN_SECONDARY}>{HOME.editSetup}</button>}
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-5">
        {asking ? (
          <div role="group" aria-label={HOME.delete} className="flex max-w-3xl flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <p className="text-[15px] text-rose-900">{HOME.deleteAsk}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void remove()}
                className="inline-flex min-h-10 cursor-pointer items-center rounded-[10px] bg-rose-700 px-3.5 text-sm font-medium text-white hover:bg-rose-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
              >
                {deleting ? HOME.deleting : HOME.deleteYes}
              </button>
              <button type="button" disabled={deleting} onClick={() => setAsking(false)} className={BTN_SECONDARY}>{HOME.deleteNo}</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAsking(true)} className="inline-flex min-h-10 cursor-pointer items-center self-start rounded-md text-[15px] font-medium text-rose-700 underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2">{HOME.delete}</button>
        )}
      </div>
    </div>
  )
}

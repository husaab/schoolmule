'use client'
// "Your timetables" (free page, returning visitors): every timetable this workspace made, to open,
// print, download and share, even with no free ones left. Each one can be renamed or deleted (with a
// confirm). Start a new one, build again from the saved setup, or delete the workspace and everything in it.

import { useId, useState, type FormEvent } from 'react'
import { inputClass } from '@/components/shared/modalKit'
import { SCHEDULE_TITLE_MAX, scheduleTitle, type SavedSchedule } from '@/lib/timetable/flow'
import { HOME } from './copy'
import FlowBar, { BTN_PRIMARY, BTN_SECONDARY } from './FlowBar'
import { BODY_FONT } from './check/ui'

export interface YourTimetablesProps {
  schoolName?: string
  runsLeft?: number
  /** The template's word: timetables for a school, schedules for a camp. */
  things: { one: string; many: string }
  /** Null while the list loads. */
  schedules: SavedSchedule[] | null
  /** The id being opened. */
  opening: string | null
  error?: string | null
  /** The workspace has a setup to build from again. */
  hasSetup: boolean
  onOpen: (id: string) => void
  /** Resolves to a message when it didn't work, null when it did. */
  onRename: (id: string, title: string) => Promise<string | null>
  onRemove: (id: string) => Promise<string | null>
  onNew: () => void
  onEditSetup: () => void
  onDelete: () => Promise<boolean>
}

const dateText = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

const DANGER =
  'inline-flex min-h-10 cursor-pointer items-center rounded-[10px] bg-rose-700 px-3.5 text-sm font-medium text-white hover:bg-rose-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70'
const QUIET =
  'inline-flex min-h-10 cursor-pointer items-center rounded-[10px] px-3 text-sm font-medium text-slate-700 hover:bg-fill focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50'

type Editing = { id: string; kind: 'rename' | 'remove' } | null

export default function YourTimetables({
  schoolName, runsLeft, things, schedules, opening, error, hasSetup, onOpen, onRename, onRemove, onNew, onEditSetup, onDelete,
}: YourTimetablesProps) {
  const inputId = useId()
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState<Editing>(null)
  const [draft, setDraft] = useState('')
  const [rowBusy, setRowBusy] = useState(false)
  const [rowError, setRowError] = useState<string | null>(null)

  const remove = async () => {
    setDeleting(true)
    const done = await onDelete()
    setDeleting(false)
    if (!done) setAsking(false)
  }

  const start = (s: SavedSchedule, kind: 'rename' | 'remove') => {
    setEditing({ id: s.id, kind })
    setDraft(s.title)
    setRowError(null)
  }
  const stop = () => {
    setEditing(null)
    setRowError(null)
  }

  const saveName = async (e: FormEvent, id: string) => {
    e.preventDefault()
    const out = scheduleTitle(draft)
    if (!out.ok) return setRowError(out.problem === 'empty' ? HOME.titleEmpty : HOME.titleLong(SCHEDULE_TITLE_MAX))
    setRowBusy(true)
    const problem = await onRename(id, out.title)
    setRowBusy(false)
    if (problem) return setRowError(problem)
    stop()
  }

  const removeOne = async (id: string) => {
    setRowBusy(true)
    const problem = await onRemove(id)
    setRowBusy(false)
    if (problem) return setRowError(problem)
    stop()
  }

  const row = (s: SavedSchedule) => {
    const made = s.createdAt ? dateText(s.createdAt) : ''
    const title = s.title || things.one.charAt(0).toUpperCase() + things.one.slice(1)
    if (editing?.id === s.id && editing.kind === 'rename') {
      return (
        <form onSubmit={(e) => void saveName(e, s.id)} className="flex flex-col gap-2">
          <label htmlFor={inputId} className="sr-only">{HOME.renameLabel(title)}</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={inputId}
              autoFocus
              value={draft}
              maxLength={SCHEDULE_TITLE_MAX + 20}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') stop()
              }}
              className={`${inputClass} min-w-0 flex-[1_1_240px] text-[15px]`}
            />
            <button type="submit" disabled={rowBusy} className={BTN_PRIMARY}>{rowBusy ? HOME.saving : HOME.save}</button>
            <button type="button" disabled={rowBusy} onClick={stop} className={BTN_SECONDARY}>{HOME.cancel}</button>
          </div>
        </form>
      )
    }
    if (editing?.id === s.id && editing.kind === 'remove') {
      return (
        <div role="group" aria-label={HOME.removeLabel(title)} className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-rose-900">{HOME.removeAsk(title)}</p>
          <div className="flex gap-2">
            <button type="button" disabled={rowBusy} onClick={() => void removeOne(s.id)} className={DANGER}>
              {rowBusy ? HOME.removing : HOME.remove}
            </button>
            <button type="button" disabled={rowBusy} onClick={stop} className={BTN_SECONDARY}>{HOME.deleteNo}</button>
          </div>
        </div>
      )
    }
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{title}</span>
          {made && <span className="text-sm text-slate-500">{HOME.made(made)}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" disabled={opening !== null} onClick={() => onOpen(s.id)} className={BTN_SECONDARY}>
            {opening === s.id ? HOME.opening : HOME.open}
          </button>
          <button type="button" aria-label={HOME.renameButton(title)} onClick={() => start(s, 'rename')} className={QUIET}>{HOME.rename}</button>
          <button type="button" aria-label={HOME.removeLabel(title)} onClick={() => start(s, 'remove')} className={QUIET}>{HOME.remove}</button>
        </div>
      </div>
    )
  }

  return (
    <div className={`${BODY_FONT} flex flex-col gap-6 text-slate-900`}>
      <FlowBar school={schoolName} runsLeft={runsLeft} />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-[34px]">{HOME.title(things.many)}</h1>
        <p className="text-base text-slate-600">{HOME.lead(schoolName)}</p>
      </div>

      <section className="flex max-w-3xl flex-col rounded-2xl border border-line bg-white">
        {schedules === null ? (
          <p className="p-5 text-[15px] text-slate-600" role="status">{HOME.loading(things.many)}</p>
        ) : schedules.length === 0 ? (
          <p className="p-5 text-[15px] text-slate-600">{HOME.none(things.many)}</p>
        ) : (
          <ul className="divide-y divide-line">
            {schedules.map((s) => (
              <li key={s.id} className={`px-5 py-3.5 ${editing?.id === s.id && editing.kind === 'remove' ? 'bg-rose-50' : ''}`}>
                {row(s)}
                {editing?.id === s.id && rowError && <p role="alert" className="mt-2 text-sm text-rose-700">{rowError}</p>}
              </li>
            ))}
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
            <p className="text-[15px] text-rose-900">{HOME.deleteAsk(things.one)}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={deleting} onClick={() => void remove()} className={DANGER}>
                {deleting ? HOME.deleting : HOME.deleteYes}
              </button>
              <button type="button" disabled={deleting} onClick={() => setAsking(false)} className={BTN_SECONDARY}>{HOME.deleteNo}</button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="inline-flex min-h-10 cursor-pointer items-center self-start rounded-md text-[15px] font-medium text-rose-700 underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2"
          >
            {HOME.delete}
          </button>
        )}
      </div>
    </div>
  )
}

'use client'
// Nothing fits, free page only: "See the closest timetable: everything placed except N lessons."
// It opens in place: the week by class, teacher or room, read only, and what was left out under it.
//
// To look at only. The closest week is never saved, never counted and never a run, so it has no
// swap, save, download, print, share or "Use this". Its view and pick are its own: nothing here
// reads or writes the generator's store.

import { useId, useMemo, useRef, useState, type ReactElement } from 'react'
import type { Closest, NothingFitsFailure } from '@/lib/timetable/flow'
import { scheduleGrid, viewChoices } from '@/lib/timetable/grid'
import type { TimetableSetup } from '@/lib/timetable/types'
import { NOTHING_FITS, RESULT, type TemplateCopy } from './copy'
import { BTN_LINK, BTN_SECONDARY } from './FlowBar'
import ScheduleGrid from './result/ScheduleGrid'
import { PickChips, ViewSwitch, type GridView } from './result/ViewControls'

export interface ClosestTimetableProps {
  closest: Closest
  /** The setup it was built from: it names the classes, teachers, rooms and subjects. */
  setup: TimetableSetup
  copy: TemplateCopy
  /** Start open. */
  defaultOpen?: boolean
}

/** The link opens and closes it; Hide closes it and hands the keyboard back to the link. */
export function closestToggle(open: boolean, press: 'link' | 'hide'): { open: boolean; focusLink: boolean } {
  return press === 'hide' ? { open: false, focusLink: true } : { open: !open, focusLink: false }
}

/**
 * What GeneratorFlow hands Nothing fits: the closest week of this failure, on the free page only.
 * Keyed on the failure, so a new Nothing fits starts closed, by class, on the first class.
 */
export function closestSlot(
  failure: NothingFitsFailure | null, mode: 'public' | 'app', setup: TimetableSetup, copy: TemplateCopy,
): ReactElement | undefined {
  if (mode === 'app' || !failure?.closest) return undefined
  return <ClosestTimetable key={failure.seq} closest={failure.closest} setup={failure.base ?? setup} copy={copy} />
}

export default function ClosestTimetable({ closest, setup, copy, defaultOpen = false }: ClosestTimetableProps) {
  const regionId = useId()
  const leftOutId = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(defaultOpen)
  const [view, setView] = useState<GridView>('class')
  const [pick, setPick] = useState<string | null>(null)

  const choices = useMemo(() => viewChoices(setup, view), [setup, view])
  const current = choices.find((c) => c.id === pick) ?? choices[0] ?? null
  const model = useMemo(
    () => (open && current ? scheduleGrid(setup, closest.sessions, view, current.id) : null),
    [open, setup, closest.sessions, view, current],
  )
  const by = { class: copy.one.groups, teacher: copy.one.people, room: copy.one.places }[view]

  const press = (which: 'link' | 'hide') => {
    const next = closestToggle(open, which)
    setOpen(next.open)
    if (next.focusLink) toggle.current?.focus()
  }

  return (
    <div className="flex flex-col gap-3 border-t border-amber-200 pt-4">
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => press('link')}
        className={`${BTN_LINK} text-left`}
      >
        {NOTHING_FITS.closest(closest.unplacedCount, closest.best, copy)}
      </button>
      <div id={regionId} hidden={!open}>
        {open && (
          <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-4 sm:p-[18px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <ViewSwitch view={view} copy={copy} onChange={(next) => {
                setView(next)
                setPick(null)
              }} />
            </div>
            <PickChips choices={choices} value={current?.id ?? null} label={RESULT.pick(by)} onChange={setPick} />
            {model && current ? (
              <div className="flex flex-col gap-2">
                <h3 className="font-display text-lg font-semibold">{current.name}</h3>
                <ScheduleGrid model={model} />
              </div>
            ) : (
              <p className="text-[15px] text-slate-600">{RESULT.nobody(copy.labels[view === 'class' ? 'groups' : view === 'teacher' ? 'people' : 'places'])}</p>
            )}
            <section aria-labelledby={leftOutId} className="flex flex-col gap-1.5">
              <h3 id={leftOutId} className="font-display text-[17px] font-semibold">{NOTHING_FITS.leftOut}</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] leading-relaxed text-slate-800">
                {closest.unplaced.map((u, i) => (
                  <li key={`${u.activityId}:${u.groupId}:${i}`}>{u.text}</li>
                ))}
              </ul>
            </section>
            <button type="button" aria-controls={regionId} onClick={() => press('hide')} className={`${BTN_SECONDARY} self-start`}>
              {NOTHING_FITS.hide}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

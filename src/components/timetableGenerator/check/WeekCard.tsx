'use client'
// "The week": a ribbon per kind of day, lessons and breaks drawn to scale, and the breaks as chips.
// "Edit the week" opens every day, its hours and its breaks for adding, changing and removing.

import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { dayRibbon } from '@/lib/timetable/ribbon'
import { breakChips, dayGroups, dayMinutes, weekLessonCount } from '@/lib/timetable/checkView'
import { applyWeekEdit, slugId, takenIds, weekProblem } from '@/lib/timetable/edits'
import { parseWhole } from '@/lib/timetable/text'
import type { SetupDay, TimetableSetup } from '@/lib/timetable/types'
import { WEEK, WEEKDAY_NAMES, type TemplateCopy } from '../copy'
import { AddButton, Card, EditorShell, FIELD, IconButton, LABEL, NumberField, TextField, TimeField } from './ui'

interface CardProps {
  setup: TimetableSetup
  copy: TemplateCopy
  highlighted: boolean
  commit: (next: TimetableSetup) => boolean
}

/** The day's segments, each lesson with its number in the day. */
function numbered(day: SetupDay, defaultMinutes: number) {
  let n = 0
  return dayRibbon(day, defaultMinutes).map((seg) => ({ ...seg, n: seg.kind === 'lesson' ? (n += 1) : 0 }))
}

function Ribbon({ day, defaultMinutes, widthPct }: { day: SetupDay; defaultMinutes: number; widthPct: number }) {
  return (
    // The hours line above and the break chips below say the same in words.
    <div aria-hidden className="flex h-10 gap-[3px] text-xs font-medium" style={{ width: `${widthPct}%` }}>
      {numbered(day, defaultMinutes).map((seg, i) =>
        seg.kind === 'lesson' ? (
          <span key={i} title={seg.label} style={{ flex: seg.minutes }} className="flex min-w-0 items-center justify-center overflow-hidden rounded-md bg-cyan-100 text-cyan-800">
            {seg.n}
          </span>
        ) : (
          <span key={i} title={seg.label} style={{ flex: seg.minutes }} className="flex min-w-0 items-center justify-center overflow-hidden truncate rounded-md bg-amber-100 px-1 text-amber-900">
            {seg.minutes >= 30 ? seg.label : ''}
          </span>
        ),
      )}
    </div>
  )
}

export default function WeekCard({ setup, copy, highlighted, commit }: CardProps) {
  const [editing, setEditing] = useState(false)
  const groups = dayGroups(setup.days)
  const longest = Math.max(1, ...setup.days.map((d) => dayMinutes(d)))
  const chips = breakChips(setup.days)

  return (
    <Card
      title={WEEK.title}
      highlighted={highlighted}
      meta={WEEK.meta(setup.defaultMinutes, copy.slots, weekLessonCount(setup))}
      actions={
        !editing && (
          <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-accent hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <Pencil className="size-3.5" aria-hidden />
            {WEEK.edit}
          </button>
        )
      }
    >
      {editing ? (
        <WeekEditor setup={setup} copy={copy} onDone={() => setEditing(false)} commit={commit} />
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            {groups.map((g, i) => (
              <div key={g.key} className={`flex flex-col gap-1.5 ${i > 0 ? 'mt-2' : ''}`}>
                <span className="text-[13px] font-medium text-slate-600">
                  {g.label} · {g.hours || WEEK.noHours}
                </span>
                {g.hours && (
                  <Ribbon day={g.days[0]} defaultMinutes={setup.defaultMinutes} widthPct={Math.max(30, (dayMinutes(g.days[0]) / longest) * 100)} />
                )}
              </div>
            ))}
          </div>
          {chips.length > 0 && (
            <ul className="flex flex-wrap gap-2 text-[13px] text-slate-600">
              {chips.map((c) => (
                <li key={c.key} className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1">{c.text}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  )
}

const cloneDays = (days: SetupDay[]): SetupDay[] => JSON.parse(JSON.stringify(days))

function WeekEditor({ setup, copy, onDone, commit }: { setup: TimetableSetup; copy: TemplateCopy; onDone: () => void; commit: CardProps['commit'] }) {
  const [days, setDays] = useState(() => cloneDays(setup.days))
  const [minutes, setMinutes] = useState(String(setup.defaultMinutes))
  const [error, setError] = useState<string | null>(null)
  const school = setup.template === 'school'

  const taken = () => new Set([...takenIds(setup), ...days.map((d) => d.id), ...days.flatMap((d) => d.breaks.map((b) => b.id))])
  const change = (i: number, next: SetupDay) => setDays((all) => all.map((d, j) => (j === i ? next : d)))

  const addDay = () => {
    const last = days[days.length - 1]
    const usedIso = new Set(days.map((d) => d.iso))
    const iso = school ? [1, 2, 3, 4, 5, 6, 7].find((n) => !usedIso.has(n)) : days.length + 1
    if (iso === undefined) return
    const label = school ? WEEKDAY_NAMES[iso - 1] : WEEK.newDay(days.length + 1)
    const fresh: SetupDay = last
      ? { ...cloneDays([last])[0], id: slugId(label, taken(), 'day'), label, iso }
      : { id: slugId(label, taken(), 'day'), label, iso, ranges: [{ startMin: copy.defaults.startMin, endMin: copy.defaults.endMin }], breaks: [] }
    setDays([...days, fresh])
  }

  const save = () => {
    const problem = weekProblem(days, setup.template)
    if (problem) return setError(WEEK.problems[problem])
    const length = parseWhole(minutes, 5)
    if (!length.ok || length.value === undefined) return setError(WEEK.lengthNeeded)
    if (commit(applyWeekEdit(setup, days, length.value))) onDone()
  }

  return (
    <EditorShell onSave={save} onCancel={onDone} saveLabel={WEEK.save} error={error}>
      <div className="max-w-56">
        <NumberField label={WEEK.length(copy.lesson.one)} value={minutes} onChange={setMinutes} min={5} />
      </div>
      {days.map((day, i) => (
        <fieldset key={day.id} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-3">
          <legend className="sr-only">{day.label}</legend>
          <div className="flex flex-wrap items-end gap-3">
            {school ? (
              <div>
                <label htmlFor={`${day.id}-weekday`} className={LABEL}>{WEEK.weekday}</label>
                <select
                  id={`${day.id}-weekday`}
                  className={`${FIELD} w-44 cursor-pointer`}
                  value={day.iso}
                  onChange={(e) => {
                    const iso = Number(e.target.value)
                    change(i, { ...day, iso, label: WEEKDAY_NAMES[iso - 1] })
                  }}
                >
                  {WEEKDAY_NAMES.map((name, n) => (
                    <option key={name} value={n + 1}>{name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="w-56">
                <TextField label={WEEK.dayName} value={day.label} onChange={(label) => change(i, { ...day, label })} />
              </div>
            )}
            <div className="ml-auto">
              <IconButton label={WEEK.removeDay(day.label)} onClick={() => setDays(days.filter((_, j) => j !== i))} icon={<Trash2 className="size-4" aria-hidden />} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-slate-700">{WEEK.hours}</span>
            {day.ranges.map((r, k) => (
              <div key={k} className="flex flex-wrap items-end gap-3">
                <div className="w-36"><TimeField label={WEEK.from} value={r.startMin} onChange={(startMin) => change(i, { ...day, ranges: day.ranges.map((x, j) => (j === k ? { ...x, startMin } : x)) })} /></div>
                <div className="w-36"><TimeField label={WEEK.to} value={r.endMin} onChange={(endMin) => change(i, { ...day, ranges: day.ranges.map((x, j) => (j === k ? { ...x, endMin } : x)) })} /></div>
                {day.ranges.length > 1 && (
                  <IconButton label={WEEK.removeHours} onClick={() => change(i, { ...day, ranges: day.ranges.filter((_, j) => j !== k) })} icon={<Trash2 className="size-4" aria-hidden />} />
                )}
              </div>
            ))}
            <AddButton
              onClick={() => {
                const end = day.ranges.length ? Math.max(...day.ranges.map((r) => r.endMin)) : copy.defaults.startMin
                const startMin = Math.min(end + 30, 1380)
                change(i, { ...day, ranges: [...day.ranges, { startMin, endMin: Math.min(startMin + 60, 1439) }] })
              }}
            >
              {WEEK.addHours}
            </AddButton>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-slate-700">{WEEK.breaks}</span>
            {day.breaks.length === 0 && <span className="text-sm text-slate-500">{WEEK.noBreaks}</span>}
            {day.breaks.map((b, k) => {
              const setBreak = (next: typeof b) => change(i, { ...day, breaks: day.breaks.map((x, j) => (j === k ? next : x)) })
              return (
                <div key={b.id} className="flex flex-wrap items-end gap-3">
                  <div className="w-44"><TextField label={WEEK.breakName} value={b.label} onChange={(label) => setBreak({ ...b, label })} /></div>
                  <div className="w-36"><TimeField label={WEEK.from} value={b.startMin} onChange={(startMin) => setBreak({ ...b, startMin })} /></div>
                  <div className="w-36"><TimeField label={WEEK.to} value={b.endMin} onChange={(endMin) => setBreak({ ...b, endMin })} /></div>
                  <IconButton label={WEEK.removeBreak(b.label)} onClick={() => change(i, { ...day, breaks: day.breaks.filter((_, j) => j !== k) })} icon={<Trash2 className="size-4" aria-hidden />} />
                </div>
              )
            })}
            <AddButton
              onClick={() => {
                const start = day.ranges[0]?.startMin ?? copy.defaults.startMin
                const startMin = Math.min(start + 120, 1380)
                const id = slugId(WEEK.newBreak, taken(), 'break')
                change(i, { ...day, breaks: [...day.breaks, { id, label: WEEK.newBreak, startMin, endMin: startMin + 15 }] })
              }}
            >
              {WEEK.addBreak}
            </AddButton>
          </div>
        </fieldset>
      ))}
      {days.length < 7 && <AddButton onClick={addDay}>{copy.add.days}</AddButton>}
    </EditorShell>
  )
}

'use client'
// "Lessons each week": classes by subjects with totals. Any cell opens that lesson to edit or delete;
// an empty cell adds one. Combined lessons say "together", split classes "split".

import { useState } from 'react'
import { lessonsGrid } from '@/lib/timetable/checkView'
import { removeActivity, slugId, takenIds, upsert } from '@/lib/timetable/edits'
import { listText, parseWhole } from '@/lib/timetable/text'
import type { TimetableSetup } from '@/lib/timetable/types'
import { CHECK, LESSONS, type TemplateCopy } from '../copy'
import { AddButton, Card, EditorShell, FIELD, LABEL, MultiPick, NumberField, TextField, UndoNote, useUndoNote } from './ui'

type Activity = TimetableSetup['activities'][number]

interface CardProps {
  setup: TimetableSetup
  copy: TemplateCopy
  highlighted: boolean
  commit: (next: TimetableSetup) => boolean
  /** Lessons an open question is about: their cells get a dashed outline until it is answered. */
  suggested?: Set<string>
}

/** What the editor below the table is showing. */
type Editing =
  | { kind: 'activity'; activity: Activity; isNew: boolean }
  | { kind: 'pick'; activityIds: string[] }
  | null

export default function LessonsTable({ setup, copy, highlighted, commit, suggested }: CardProps) {
  const [editing, setEditing] = useState<Editing>(null)
  const undoNote = useUndoNote()
  const grid = lessonsGrid(setup)
  const { labels, lesson } = copy

  const blank = (name = '', groupIds: string[] = []): Activity => ({ id: '', name, groupIds, peopleIds: [], perWeek: 1 })

  const openCell = (groupId: string, name: string, activityIds: string[]) => {
    if (activityIds.length === 1) {
      const activity = setup.activities.find((a) => a.id === activityIds[0])
      if (activity) setEditing({ kind: 'activity', activity, isNew: false })
    } else if (activityIds.length > 1) {
      setEditing({ kind: 'pick', activityIds })
    } else {
      setEditing({ kind: 'activity', activity: blank(name, [groupId]), isNew: true })
    }
  }

  const save = (activity: Activity, isNew: boolean) => {
    const withId = isNew ? { ...activity, id: slugId(activity.name, takenIds(setup), lesson.one) } : activity
    if (commit(upsert(setup, 'activities', withId))) setEditing(null)
  }

  const who = (a: Activity) => {
    const groups = setup.groups.filter((g) => a.groupIds.includes(g.id)).map((g) => g.name)
    const people = setup.people.filter((p) => a.peopleIds.includes(p.id)).map((p) => p.name)
    return [listText(groups), listText(people)].filter(Boolean).join(' · ')
  }

  return (
    <Card title={lesson.title} highlighted={highlighted}>
      {grid.columns.length > 0 && grid.rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] border-separate border-spacing-0 overflow-hidden rounded-xl border border-line text-sm">
            <thead>
              <tr className="bg-slate-50">
                <th scope="col" className="border-b border-line px-3 py-2.5 text-left font-medium text-slate-600">{labels.groups}</th>
                {grid.columns.map((name) => (
                  <th key={name} scope="col" className="border-b border-line px-3 py-2.5 text-left font-medium text-slate-600">{name}</th>
                ))}
                <th scope="col" className="border-b border-line px-3 py-2.5 text-right font-medium text-slate-600">{LESSONS.total}</th>
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((row) => (
                <tr key={row.group.id} className="[&:last-child>*]:border-b-0">
                  <th scope="row" className="border-b border-line px-3 py-1.5 text-left font-medium text-slate-900">{row.group.name}</th>
                  {grid.columns.map((name) => {
                    const cell = row.cells.get(name)
                    const tags = [cell?.together && LESSONS.together, cell?.split && LESSONS.split].filter(Boolean)
                    const waiting = !!cell && cell.activityIds.some((id) => suggested?.has(id))
                    const label = cell ? LESSONS.cellLabel(name, row.group.name) : LESSONS.addCell(name, row.group.name)
                    return (
                      <td key={name} className="border-b border-line p-0.5">
                        <button
                          type="button"
                          onClick={() => openCell(row.group.id, name, cell?.activityIds ?? [])}
                          aria-label={waiting ? LESSONS.suggestedCell(label) : label}
                          className={`w-full cursor-pointer rounded-lg border-[1.5px] px-2.5 py-1 text-left hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            waiting ? 'border-dashed border-slate-500' : 'border-transparent'
                          } ${cell ? 'text-slate-900' : 'text-slate-400'}`}
                        >
                          {cell ? [cell.count, ...tags].join(', ') : LESSONS.emptyCell}
                        </button>
                      </td>
                    )
                  })}
                  <td className="border-b border-line px-3 py-1.5 text-right font-medium text-slate-900">{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !setup.pairings && <p className="text-sm text-slate-500">{LESSONS.empty(lesson.many)}</p>
      )}
      {grid.rows.some((row) => [...row.cells.values()].some((c) => c.activityIds.some((id) => suggested?.has(id)))) && (
        <p className="-mt-1 flex items-center gap-2 text-[13px] text-slate-600">
          <span aria-hidden className="size-3 rounded-[3px] border-[1.5px] border-dashed border-slate-500" />
          {LESSONS.suggested}
        </p>
      )}

      {setup.pairings && (
        <p className="text-sm text-slate-700">
          {LESSONS.pairings(copy.one.groups, setup.pairings.perPair, setup.pairings.minutes, lesson.one)}
        </p>
      )}

      {editing?.kind === 'pick' && (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-slate-50/60 p-4">
          <span className="text-sm font-medium text-slate-700">{LESSONS.which}</span>
          <div className="flex flex-wrap gap-2">
            {editing.activityIds.map((id) => {
              const activity = setup.activities.find((a) => a.id === id)
              if (!activity) return null
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditing({ kind: 'activity', activity, isNew: false })}
                  className="min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 text-left text-sm hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="font-medium">{activity.name}</span>
                  <span className="text-slate-500"> · {who(activity)}</span>
                </button>
              )
            })}
          </div>
          <button type="button" onClick={() => setEditing(null)} className="self-start text-sm text-slate-600 hover:underline">{CHECK.cancel}</button>
        </div>
      )}

      {editing?.kind === 'activity' && (
        <ActivityEditor
          key={`${editing.activity.id}|${editing.activity.name}|${editing.activity.groupIds.join(',')}`}
          setup={setup}
          copy={copy}
          activity={editing.activity}
          onCancel={() => setEditing(null)}
          onSave={(a) => save(a, editing.isNew)}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  const { activity } = editing
                  if (commit(removeActivity(setup, activity.id))) {
                    undoNote.remember(CHECK.deleted(`${activity.name}${who(activity) ? ` (${who(activity)})` : ''}`))
                    setEditing(null)
                  }
                }
          }
        />
      )}

      {!editing && <AddButton onClick={() => setEditing({ kind: 'activity', activity: blank(), isNew: true })}>{copy.add.activities}</AddButton>}
      <UndoNote note={undoNote.note} onUndo={undoNote.undo} />
    </Card>
  )
}

function ActivityEditor({
  setup, copy, activity, onSave, onCancel, onDelete,
}: {
  setup: TimetableSetup
  copy: TemplateCopy
  activity: Activity
  onSave: (a: Activity) => void
  onCancel: () => void
  onDelete?: () => void
}) {
  const [name, setName] = useState(activity.name)
  const [groupIds, setGroupIds] = useState(activity.groupIds)
  const [peopleIds, setPeopleIds] = useState(activity.peopleIds)
  const [placeId, setPlaceId] = useState(activity.placeId ?? '')
  const [perWeek, setPerWeek] = useState(String(activity.perWeek))
  const [minutes, setMinutes] = useState(activity.minutes?.toString() ?? '')
  const [maxPerDay, setMaxPerDay] = useState(activity.maxPerDay?.toString() ?? '')
  const [split, setSplit] = useState(activity.parallelGroup ?? '')
  const [error, setError] = useState<string | null>(null)
  const { labels, one } = copy
  const names = [...new Set(setup.activities.map((a) => a.name))]
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  const save = () => {
    if (!name.trim()) return setError(CHECK.nameNeeded)
    if (!groupIds.length) return setError(LESSONS.needsGroup(one.groups))
    const week = parseWhole(perWeek, 1)
    if (!week.ok || week.value === undefined) return setError(LESSONS.perWeekNeeded)
    const length = parseWhole(minutes, 5)
    const most = parseWhole(maxPerDay, 1)
    if (!length.ok || !most.ok) return setError(CHECK.wholeNumber)
    const next: Activity = { ...activity, name: name.trim(), groupIds, peopleIds, perWeek: week.value }
    if (placeId) next.placeId = placeId
    else delete next.placeId
    if (length.value !== undefined) next.minutes = length.value
    else delete next.minutes
    if (most.value !== undefined) next.maxPerDay = most.value
    else delete next.maxPerDay
    if (split.trim()) next.parallelGroup = split.trim()
    else delete next.parallelGroup
    onSave(next)
  }

  const listId = `lesson-names-${activity.id || 'new'}`
  return (
    <EditorShell onSave={save} onCancel={onCancel} error={error}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label={LESSONS.name} value={name} onChange={setName} list={listId} autoFocus={!activity.name} />
        <datalist id={listId}>
          {names.map((n) => <option key={n} value={n} />)}
        </datalist>
        <div>
          <label htmlFor={`${listId}-place`} className={LABEL}>{LESSONS.place(one.places)}</label>
          <select id={`${listId}-place`} className={`${FIELD} cursor-pointer`} value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
            <option value="">{LESSONS.placeAny}</option>
            {setup.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      </div>
      <MultiPick
        label={labels.groups}
        options={setup.groups.map((g) => ({ key: g.id, name: g.name }))}
        stateOf={(id) => (groupIds.includes(id) ? 'on' : 'off')}
        onToggle={(id) => setGroupIds(toggle(groupIds, id))}
        hint={LESSONS.togetherHint}
        empty={copy.add.groups}
      />
      <MultiPick
        label={labels.people}
        options={setup.people.map((p) => ({ key: p.id, name: p.name }))}
        stateOf={(id) => (peopleIds.includes(id) ? 'on' : 'off')}
        onToggle={(id) => setPeopleIds(toggle(peopleIds, id))}
        hint={LESSONS.anyOf}
        empty={copy.add.people}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label={LESSONS.perWeek} value={perWeek} onChange={setPerWeek} min={1} />
        <NumberField label={LESSONS.minutes} value={minutes} onChange={setMinutes} min={5} hint={LESSONS.minutesHint(setup.defaultMinutes)} />
        <NumberField label={LESSONS.maxPerDay} value={maxPerDay} onChange={setMaxPerDay} min={1} hint={CHECK.noLimit} />
      </div>
      <div className="sm:max-w-sm">
        <TextField label={`${LESSONS.splitLabel} ${CHECK.optional}`} value={split} onChange={setSplit} hint={LESSONS.splitHint} />
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} className="self-start text-sm font-medium text-rose-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {CHECK.deleteNamed(activity.name)}
        </button>
      )}
    </EditorShell>
  )
}

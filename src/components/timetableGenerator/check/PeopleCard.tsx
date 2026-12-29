'use client'
// "Classes and teachers" (in each template's words): the groups as chips, a row per person with what
// they take, and the places. Each can be added, renamed or edited, and deleted with an Undo.

import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { personSummary } from '@/lib/timetable/checkView'
import { removeGroup, removePerson, removePlace, slugId, takenIds, upsert } from '@/lib/timetable/edits'
import { parseWhole } from '@/lib/timetable/text'
import type { TimetableSetup } from '@/lib/timetable/types'
import { CHECK, PEOPLE, countOf, type TemplateCopy } from '../copy'
import { AddButton, Card, EditorShell, IconButton, NameList, NumberField, TextField, UndoNote, useUndoNote } from './ui'

type Person = TimetableSetup['people'][number]

interface CardProps {
  setup: TimetableSetup
  copy: TemplateCopy
  highlighted: boolean
  commit: (next: TimetableSetup) => boolean
}

export default function PeopleCard({ setup, copy, highlighted, commit }: CardProps) {
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const undoNote = useUndoNote()
  const { labels, one, add, lesson } = copy
  const newId = (name: string, fallback: string) => slugId(name, takenIds(setup), fallback)

  const remove = (next: TimetableSetup, note: string) => {
    if (commit(next)) undoNote.remember(note)
  }

  return (
    <Card
      title={PEOPLE.title(labels)}
      highlighted={highlighted}
      meta={`${countOf(setup.groups.length, one.groups, labels.groups.toLowerCase())} · ${countOf(setup.people.length, one.people, labels.people.toLowerCase())}`}
    >
      <NameList
        items={setup.groups}
        addLabel={add.groups}
        empty={PEOPLE.none(labels.groups)}
        onAdd={(name) => commit(upsert(setup, 'groups', { id: newId(name, one.groups), name }))}
        onRename={(id, name) => commit(upsert(setup, 'groups', { id, name }))}
        onDelete={(id) => {
          const name = setup.groups.find((g) => g.id === id)?.name ?? ''
          remove(removeGroup(setup, id), PEOPLE.deletedGroup(name, lesson.many))
        }}
      />

      <div className="flex flex-col rounded-xl border border-line">
        {setup.people.length === 0 && editing !== 'new' && (
          <p className="px-3.5 py-3 text-sm text-slate-500">{PEOPLE.none(labels.people)}</p>
        )}
        {setup.people.map((person) =>
          editing === person.id ? (
            <div key={person.id} className="border-b border-line p-2 last:border-b-0">
              <PersonEditor
                person={person}
                onCancel={() => setEditing(null)}
                onSave={(p) => {
                  if (commit(upsert(setup, 'people', p))) setEditing(null)
                }}
              />
            </div>
          ) : (
            <div key={person.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3.5 py-2.5 last:border-b-0">
              <strong className="flex-[0_0_13rem] text-sm font-semibold text-slate-900">{person.name}</strong>
              <span className="min-w-0 flex-[1_1_16rem] text-sm text-slate-600">
                {personSummary(person, setup, labels.groups) || PEOPLE.noLessons(lesson.many)}
              </span>
              <span className="flex">
                <IconButton label={PEOPLE.editPerson(person.name)} onClick={() => setEditing(person.id)} icon={<Pencil className="size-4" aria-hidden />} />
                <IconButton
                  label={CHECK.deleteNamed(person.name)}
                  onClick={() => remove(removePerson(setup, person.id), PEOPLE.deletedPerson(person.name, lesson.many))}
                  icon={<Trash2 className="size-4" aria-hidden />}
                />
              </span>
            </div>
          ),
        )}
        {editing === 'new' && (
          <div className="p-2">
            <PersonEditor
              person={null}
              onCancel={() => setEditing(null)}
              onSave={(p) => {
                if (commit(upsert(setup, 'people', { ...p, id: newId(p.name, one.people) }))) setEditing(null)
              }}
            />
          </div>
        )}
      </div>
      {editing !== 'new' && <AddButton onClick={() => setEditing('new')}>{add.people}</AddButton>}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{labels.places}</h3>
        <NameList
          items={setup.places}
          addLabel={add.places}
          empty={PEOPLE.none(labels.places)}
          onAdd={(name) => commit(upsert(setup, 'places', { id: newId(name, one.places), name }))}
          onRename={(id, name) => commit(upsert(setup, 'places', { id, name }))}
          onDelete={(id) => remove(removePlace(setup, id), CHECK.deleted(setup.places.find((p) => p.id === id)?.name ?? ''))}
        />
      </div>

      <UndoNote note={undoNote.note} onUndo={undoNote.undo} />
    </Card>
  )
}

function PersonEditor({ person, onSave, onCancel }: { person: Person | null; onSave: (p: Person) => void; onCancel: () => void }) {
  const [name, setName] = useState(person?.name ?? '')
  const [role, setRole] = useState(person?.role ?? '')
  const [perDay, setPerDay] = useState(person?.maxPerDay?.toString() ?? '')
  const [perWeek, setPerWeek] = useState(person?.maxPerWeek?.toString() ?? '')
  const [days, setDays] = useState(person?.maxDaysPerWeek?.toString() ?? '')
  const [error, setError] = useState<string | null>(null)

  const save = () => {
    if (!name.trim()) return setError(CHECK.nameNeeded)
    const limits = { maxPerDay: parseWhole(perDay), maxPerWeek: parseWhole(perWeek), maxDaysPerWeek: parseWhole(days, 1) }
    if (Object.values(limits).some((l) => !l.ok)) return setError(CHECK.wholeNumber)
    const next: Person = { ...(person ?? { id: '' }), name: name.trim() }
    if (role.trim()) next.role = role.trim()
    else delete next.role
    for (const [key, parsed] of Object.entries(limits) as [keyof typeof limits, ReturnType<typeof parseWhole>][]) {
      if (parsed.ok && parsed.value !== undefined) next[key] = parsed.value
      else delete next[key]
    }
    onSave(next)
  }

  return (
    <EditorShell onSave={save} onCancel={onCancel} error={error}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label={PEOPLE.name} value={name} onChange={setName} autoFocus />
        <TextField label={`${PEOPLE.role} ${CHECK.optional}`} value={role} onChange={setRole} />
      </div>
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-1.5 text-sm font-medium text-slate-700">{PEOPLE.limits}</legend>
        <NumberField label={PEOPLE.maxPerDay} value={perDay} onChange={setPerDay} />
        <NumberField label={PEOPLE.maxPerWeek} value={perWeek} onChange={setPerWeek} />
        <NumberField label={PEOPLE.maxDaysPerWeek} value={days} onChange={setDays} min={1} />
      </fieldset>
      <p className="-mt-2 text-xs text-slate-500">{CHECK.noLimit}</p>
    </EditorShell>
  )
}

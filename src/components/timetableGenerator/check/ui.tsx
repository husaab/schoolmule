'use client'
// Small pieces the Check cards share. No route-group providers, no framer: they run on the public
// website and inside SchoolMule alike, with the repo's tokens.

import { useId, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { inputClass } from '@/components/shared/modalKit'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { fromTimeValue, toTimeValue } from '@/lib/timetable/time'
import type { TimetableSetup } from '@/lib/timetable/types'
import { CHECK } from '../copy'

/** Roboto body text: the website's wrapper sets Outfit on everything, so the steps set it back. */
export const BODY_FONT = 'font-[family-name:var(--font-roboto),system-ui,sans-serif]'

export const FIELD = `${inputClass} min-h-10`
export const LABEL = 'mb-1.5 block text-sm font-medium text-slate-700'
export const HINT = 'mt-1 text-xs text-slate-500'

export function Card({
  title,
  meta,
  actions,
  highlighted = false,
  children,
}: {
  title: string
  meta?: ReactNode
  actions?: ReactNode
  highlighted?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={`flex flex-col gap-4 rounded-2xl border bg-white p-5 transition-[box-shadow,background-color,border-color] duration-500 sm:p-6 ${
        highlighted ? 'border-amber-300 bg-amber-50/40 ring-2 ring-amber-200' : 'border-line'
      }`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="font-display text-[19px] font-semibold text-slate-900">{title}</h2>
        <div className="flex flex-wrap items-center gap-3">
          {meta && <span className="text-[13px] text-slate-500">{meta}</span>}
          {actions}
        </div>
      </div>
      {children}
    </section>
  )
}

export function IconButton({ label, onClick, icon }: { label: string; onClick: () => void; icon: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {icon}
    </button>
  )
}

/** "Add a class": a quiet text button in the brand colour. */
export function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 self-start rounded-lg px-2 text-sm font-medium text-accent transition-colors hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <Plus className="size-4" aria-hidden />
      {children}
    </button>
  )
}

export function FieldError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm text-rose-700">
      {message}
    </p>
  )
}

export function TextField({
  label, value, onChange, hint, list, autoFocus,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: string
  list?: string
  autoFocus?: boolean
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input id={id} className={FIELD} value={value} list={list} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      {hint && <p className={HINT}>{hint}</p>}
    </div>
  )
}

export function NumberField({
  label, value, onChange, hint, min = 0,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: string
  min?: number
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input id={id} type="number" inputMode="numeric" min={min} step={1} className={FIELD} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint && <p className={HINT}>{hint}</p>}
    </div>
  )
}

export function TimeField({ label, value, onChange }: { label: string; value: number; onChange: (min: number) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input
        id={id}
        type="time"
        step={60}
        className={FIELD}
        value={toTimeValue(value)}
        onChange={(e) => {
          const min = fromTimeValue(e.target.value)
          if (min !== null) onChange(min)
        }}
      />
    </div>
  )
}

export type PickState = 'on' | 'some' | 'off'

/** Toggle chips for picking several things from a list. */
export function MultiPick({
  label, options, stateOf, onToggle, hint, empty,
}: {
  label: string
  options: { key: string; name: string }[]
  stateOf: (key: string) => PickState
  onToggle: (key: string) => void
  hint?: string
  empty?: string
}) {
  return (
    <fieldset>
      <legend className={LABEL}>{label}</legend>
      {options.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {options.map((o) => {
            const state = stateOf(o.key)
            return (
              <button
                key={o.key}
                type="button"
                aria-pressed={state === 'on' ? true : state === 'some' ? 'mixed' : false}
                onClick={() => onToggle(o.key)}
                className={`min-h-9 cursor-pointer rounded-lg border px-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  state === 'on'
                    ? 'border-accent bg-accent text-on-accent'
                    : state === 'some'
                      ? 'border-dashed border-accent bg-accent-soft text-slate-900'
                      : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                {o.name}
              </button>
            )
          })}
        </div>
      )}
      {hint && <p className={HINT}>{hint}</p>}
    </fieldset>
  )
}

/** A choice between two or three words, as pressed buttons. */
export function Choice<T extends string>({
  label, options, value, onChange, disabled,
}: {
  label: string
  options: { id: T; label: string }[]
  value: T
  onChange: (v: T) => void
  disabled?: boolean
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex h-10 rounded-lg bg-fill p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={`cursor-pointer rounded-md px-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60 ${
            o.id === value ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function EditorShell({ children, onSave, onCancel, saveLabel = CHECK.save, error }: {
  children: ReactNode
  onSave: () => void
  onCancel: () => void
  saveLabel?: string
  error: string | null
}) {
  return (
    <form
      // Our own checks run on Save; the browser's would refuse a read time like 10:12 or a blank number.
      noValidate
      className="flex flex-col gap-4 rounded-xl border border-line bg-slate-50/60 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel()
      }}
    >
      {children}
      <FieldError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
          {saveLabel}
        </button>
        <button type="button" onClick={onCancel} className="inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {CHECK.cancel}
        </button>
      </div>
    </form>
  )
}

/**
 * The card's last delete, with an Undo that stays only while that delete is still the latest change
 * (the store's undo goes back one step, whatever it was).
 */
export function useUndoNote() {
  const setup = useTimetableGeneratorStore((s) => s.setup)
  const undo = useTimetableGeneratorStore((s) => s.undo)
  const [last, setLast] = useState<{ text: string; after: TimetableSetup | null } | null>(null)
  const live = !!last && last.after === setup
  return {
    note: live ? last.text : null,
    remember: (text: string) => setLast({ text, after: useTimetableGeneratorStore.getState().setup }),
    undo: () => {
      if (!live) return
      undo()
      setLast(null)
    },
  }
}

export function UndoNote({ note, onUndo }: { note: string | null; onUndo: () => void }) {
  return (
    <div aria-live="polite">
      {note && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-fill px-3 py-2 text-sm text-slate-700">
          <span>{note}</span>
          <button type="button" onClick={onUndo} className="cursor-pointer font-medium text-accent underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            {CHECK.undo}
          </button>
        </div>
      )}
    </div>
  )
}

/** A name in a chip: click to rename, × to delete. */
export function NameChip({ name, onRename, onDelete }: { name: string; onRename: (name: string) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  if (editing) {
    return (
      <InlineName
        value={draft}
        onChange={setDraft}
        onSave={() => {
          if (!draft.trim()) return
          onRename(draft.trim())
          setEditing(false)
        }}
        onCancel={() => setEditing(false)}
      />
    )
  }
  return (
    <span className="inline-flex items-center rounded-lg bg-fill text-sm font-medium text-slate-900">
      <button
        type="button"
        onClick={() => {
          setDraft(name)
          setEditing(true)
        }}
        aria-label={CHECK.edit(name)}
        className="min-h-9 cursor-pointer rounded-l-lg py-1.5 pl-3 pr-1.5 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {name}
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={CHECK.deleteNamed(name)}
        className="flex min-h-9 cursor-pointer items-center rounded-r-lg px-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </span>
  )
}

export function InlineName({ value, onChange, onSave, onCancel }: { value: string; onChange: (v: string) => void; onSave: () => void; onCancel: () => void }) {
  return (
    <form
      noValidate
      className="inline-flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
    >
      <input
        autoFocus
        aria-label={CHECK.nameLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel()
        }}
        className={`${inputClass} min-h-9 w-44 py-1.5`}
      />
      <button type="submit" className="min-h-9 cursor-pointer rounded-lg bg-accent px-3 text-sm font-medium text-on-accent hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        {CHECK.save}
      </button>
      <button type="button" onClick={onCancel} className="min-h-9 cursor-pointer rounded-lg px-2 text-sm text-slate-600 hover:bg-fill focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        {CHECK.cancel}
      </button>
    </form>
  )
}

/** A list of names in chips, with an add button that becomes a field. */
export function NameList({
  items, addLabel, onAdd, onRename, onDelete, empty,
}: {
  items: { id: string; name: string }[]
  addLabel: string
  onAdd: (name: string) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
  empty: string
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {items.length === 0 && !adding && <span className="text-sm text-slate-500">{empty}</span>}
      {items.map((item) => (
        <NameChip key={item.id} name={item.name} onRename={(name) => onRename(item.id, name)} onDelete={() => onDelete(item.id)} />
      ))}
      {adding ? (
        <InlineName
          value={draft}
          onChange={setDraft}
          onSave={() => {
            if (!draft.trim()) return
            onAdd(draft.trim())
            setDraft('')
          }}
          onCancel={() => {
            setAdding(false)
            setDraft('')
          }}
        />
      ) : (
        <AddButton onClick={() => setAdding(true)}>{addLabel}</AddButton>
      )}
    </div>
  )
}

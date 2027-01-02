'use client'
// "Your rules": each with a Must or Prefer chip that switches between the two, its plain sentence,
// where it came from, and edit and remove. "Add a rule" opens the rule editor.

import { useState } from 'react'
import { HelpCircle, Lock, Pencil, X } from 'lucide-react'
import { removeRule, slugId, takenIds, upsert } from '@/lib/timetable/edits'
import { isAlwaysKept, isAssumed, newRule, ruleCardText, sourceLine, toggleStrength } from '@/lib/timetable/rules'
import type { SetupRule, TimetableSetup } from '@/lib/timetable/types'
import { RULES, type TemplateCopy } from '../copy'
import RuleEditor from './RuleEditor'
import { AddButton, Card, IconButton, UndoNote, useUndoNote } from './ui'

interface CardProps {
  setup: TimetableSetup
  copy: TemplateCopy
  highlighted: boolean
  commit: (next: TimetableSetup) => boolean
  /** Rules an open question is about, with that question's id: their chip says "Answer". */
  asks?: Map<string, string>
  /** "Answer" was pressed: take the person to that question. */
  onAsk?: (questionId: string) => void
}

const CHIP = 'flex w-[92px] flex-none items-center justify-center gap-1 rounded-lg border-[1.5px] min-h-9 text-[13px] font-medium'

function chipClass(rule: SetupRule) {
  if (isAssumed(rule)) return `${CHIP} border-dashed border-slate-500 bg-white text-slate-600`
  return rule.strength === 'must' ? `${CHIP} border-accent bg-accent text-on-accent` : `${CHIP} border-accent bg-white text-accent`
}

/** `about`: the rule's sentence, so the chip's name says which rule it switches (the planner's Rules tab). */
export function StrengthChip({ rule, onToggle, onAsk, about }: { rule: SetupRule; onToggle: () => void; onAsk?: () => void; about?: string }) {
  if (onAsk) {
    return (
      <button
        type="button"
        onClick={onAsk}
        aria-label={RULES.askAria}
        className={`${CHIP} cursor-pointer border-amber-400 bg-amber-50 text-amber-900 transition-colors hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2`}
      >
        <HelpCircle className="size-3.5" aria-hidden />
        {RULES.ask}
      </button>
    )
  }
  if (isAlwaysKept(rule)) {
    return (
      <span className={`${CHIP} border-accent bg-accent text-on-accent`} title={RULES.alwaysAria} aria-label={RULES.alwaysAria}>
        <Lock className="size-3" aria-hidden />
        {RULES.alwaysKept}
      </span>
    )
  }
  const label = rule.strength === 'must' ? RULES.must : RULES.prefer
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={about ? RULES.chipRule(label, about) : RULES.chipAria(label)}
      className={`${chipClass(rule)} cursor-pointer transition-colors hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2`}
    >
      {label}
    </button>
  )
}

export default function RulesList({ setup, copy, highlighted, commit, asks, onAsk }: CardProps) {
  const [editing, setEditing] = useState<SetupRule | null>(null)
  const [isNew, setIsNew] = useState(false)
  const undoNote = useUndoNote()

  const startNew = () => {
    setIsNew(true)
    setEditing(newRule('availability', setup, slugId('rule', takenIds(setup), 'rule')))
  }

  const save = (rule: SetupRule) => {
    if (commit(upsert(setup, 'rules', rule))) setEditing(null)
  }

  const editor = editing && (
    <RuleEditor key={editing.id} setup={setup} copy={copy} rule={editing} onSave={save} onCancel={() => setEditing(null)} />
  )

  return (
    <Card title={RULES.title} highlighted={highlighted} meta={RULES.meta(setup.rules.length)}>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-slate-600">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px] bg-accent" />{RULES.legendMust}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px] border-[1.5px] border-accent" />{RULES.legendPrefer}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px] border-[1.5px] border-dashed border-slate-500" />{RULES.legendAssumed}</span>
        {!!asks?.size && (
          <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px] border-[1.5px] border-amber-400 bg-amber-50" />{RULES.legendAsk}</span>
        )}
      </div>

      {setup.rules.length === 0 && !editing && <p className="text-sm text-slate-500">{RULES.none}</p>}

      <ul className="flex flex-col">
        {setup.rules.map((rule) =>
          editing && !isNew && editing.id === rule.id ? (
            <li key={rule.id} className="border-t border-slate-100 py-3">{editor}</li>
          ) : (
            <li key={rule.id} className="flex items-start gap-3.5 border-t border-slate-100 py-3">
              <StrengthChip
                rule={rule}
                onToggle={() => commit(upsert(setup, 'rules', toggleStrength(rule)))}
                onAsk={asks?.has(rule.id) && onAsk ? () => onAsk(asks.get(rule.id)!) : undefined}
              />
              <div className="flex min-w-0 flex-auto flex-col gap-0.5">
                <span className="text-[15px] font-medium leading-snug text-slate-900">{ruleCardText(rule, setup)}</span>
                <span className="text-[13px] leading-snug text-slate-500">{sourceLine(rule.source)}</span>
              </div>
              <IconButton
                label={RULES.edit}
                onClick={() => {
                  setIsNew(false)
                  setEditing(rule)
                }}
                icon={<Pencil className="size-4" aria-hidden />}
              />
              <IconButton
                label={RULES.remove}
                onClick={() => {
                  if (commit(removeRule(setup, rule.id))) undoNote.remember(RULES.removed)
                }}
                icon={<X className="size-4" aria-hidden />}
              />
            </li>
          ),
        )}
      </ul>

      {editing && isNew ? editor : !editing && <AddButton onClick={startNew}>{RULES.add}</AddButton>}
      <UndoNote note={undoNote.note} onUndo={undoNote.undo} />
    </Card>
  )
}

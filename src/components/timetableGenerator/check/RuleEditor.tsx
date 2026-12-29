'use client'
// Adding or editing a rule by hand: its kind, Must or Prefer, who or what it is about, and the few
// settings each kind has (times, numbers, a tick box, the lessons that come first, a break).

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import {
  RULE_KINDS, finishRule, isAlwaysKept, ruleProblem, ruleTargetKeys, withKind,
  type RuleKind, type RuleWindow, type TargetKey,
} from '@/lib/timetable/rules'
import { timeSpan } from '@/lib/timetable/time'
import type { SetupRule, TimetableSetup } from '@/lib/timetable/types'
import { RULES, targetLabel, type TemplateCopy } from '../copy'
import { AddButton, Choice, EditorShell, FIELD, HINT, IconButton, LABEL, MultiPick, NumberField, TimeField, type PickState } from './ui'

const ABOUT_LESSONS = new Set<RuleKind>(['window', 'spread', 'avoid_after'])

const listFor = (setup: TimetableSetup, key: TargetKey) =>
  ({ activityIds: setup.activities, peopleIds: setup.people, groupIds: setup.groups, placeIds: setup.places })[key]

/** Lessons are picked by name: "Math" means every class's Math. */
function lessonPicker(setup: TimetableSetup, selected: string[]) {
  const names = [...new Set(setup.activities.map((a) => a.name))]
  const idsOf = (name: string) => setup.activities.filter((a) => a.name === name).map((a) => a.id)
  return {
    options: names.map((name) => ({ key: name, name })),
    stateOf: (name: string): PickState => {
      const ids = idsOf(name)
      const n = ids.filter((id) => selected.includes(id)).length
      return n === 0 ? 'off' : n === ids.length ? 'on' : 'some'
    },
    toggle: (name: string): string[] => {
      const ids = idsOf(name)
      return ids.some((id) => selected.includes(id)) ? selected.filter((id) => !ids.includes(id)) : [...selected, ...ids]
    },
  }
}

const toggleId = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

export default function RuleEditor({
  setup, copy, rule, onSave, onCancel, kinds = RULE_KINDS, check, withSpares = true,
}: {
  setup: TimetableSetup
  copy: TemplateCopy
  rule: SetupRule
  onSave: (rule: SetupRule) => void
  onCancel: () => void
  /** The kinds on offer (the Schedule Planner leaves some out). */
  kinds?: RuleKind[]
  /** One more check before saving: a plain sentence, or null. */
  check?: (rule: SetupRule) => string | null
  /** The Schedule Planner keeps spares a day on the teacher, so its editor leaves that box out. */
  withSpares?: boolean
}) {
  const [draft, setDraft] = useState(rule)
  const [error, setError] = useState<string | null>(null)
  const p = draft.params
  const locked = isAlwaysKept(draft)
  const setParams = (params: Record<string, unknown>) => setDraft({ ...draft, params })
  const setNum = (key: string, value: string) => {
    const next = { ...p }
    if (value === '') delete next[key]
    else next[key] = Number(value)
    setParams(next)
  }
  const numText = (key: string) => (typeof p[key] === 'number' ? String(p[key]) : '')
  const setTarget = (key: TargetKey, ids: string[]) => setDraft({ ...draft, target: { ...draft.target, [key]: ids } })

  // Every list the rule had when the editor opened stays on screen, even once emptied here.
  const targetKeys = [...new Set([...ruleTargetKeys(draft), ...ruleTargetKeys({ ...rule, kind: draft.kind })])]

  const save = () => {
    const problem = ruleProblem(draft, setup)
    if (problem) return setError(RULES.problems[problem])
    const more = check?.(draft)
    if (more) return setError(more)
    onSave(finishRule(draft, setup))
  }

  const windows = (Array.isArray(p.windows) ? p.windows : []) as RuleWindow[]
  const setWindows = (ws: RuleWindow[]) => setParams({ ...p, windows: ws })
  const breaks = [...new Map(setup.days.flatMap((d) => d.breaks).map((b) => [b.id, b])).values()]
  const before = lessonPicker(setup, Array.isArray(p.beforeActivityIds) ? (p.beforeActivityIds as string[]) : [])

  return (
    <EditorShell onSave={save} onCancel={onCancel} saveLabel={RULES.save} error={error}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-60">
          <label htmlFor={`${rule.id}-kind`} className={LABEL}>{RULES.kind}</label>
          <select
            id={`${rule.id}-kind`}
            className={`${FIELD} cursor-pointer`}
            value={draft.kind}
            onChange={(e) => setDraft(withKind(draft, e.target.value as RuleKind, setup))}
          >
            {(kinds.includes(draft.kind) ? kinds : [draft.kind, ...kinds]).map((k) => <option key={k} value={k}>{RULES.kinds[k]}</option>)}
          </select>
        </div>
        <div>
          <span className={LABEL}>{RULES.strength}</span>
          <Choice
            label={RULES.strength}
            options={[{ id: 'must', label: RULES.must }, { id: 'prefer', label: RULES.prefer }]}
            value={locked ? 'must' : draft.strength}
            onChange={(strength) => setDraft({ ...draft, strength })}
            disabled={locked}
          />
        </div>
      </div>
      {locked && <p className={`${HINT} -mt-2`}>{RULES.alwaysKeptHint}</p>}

      {targetKeys.map((key) => {
        const selected = draft.target[key] ?? []
        const label = draft.kind === 'order' && key === 'activityIds' ? RULES.orderSecond : targetLabel(key, copy.labels)
        if (key === 'activityIds') {
          const picker = lessonPicker(setup, selected)
          return (
            <MultiPick key={key} label={label} options={picker.options} stateOf={picker.stateOf} onToggle={(name) => setTarget(key, picker.toggle(name))} empty={copy.add.activities} />
          )
        }
        return (
          <MultiPick
            key={key}
            label={label}
            options={listFor(setup, key).map((x) => ({ key: x.id, name: x.name }))}
            stateOf={(id) => (selected.includes(id) ? 'on' : 'off')}
            onToggle={(id) => setTarget(key, toggleId(selected, id))}
            empty={copy.add[key === 'peopleIds' ? 'people' : key === 'groupIds' ? 'groups' : 'places']}
          />
        )
      })}
      {draft.kind !== 'same_time' && draft.kind !== 'order' && (
        <p className={`${HINT} -mt-2`}>{ABOUT_LESSONS.has(draft.kind) ? RULES.everyLesson : RULES.everyone}</p>
      )}

      {(draft.kind === 'window' || draft.kind === 'availability') && (
        <div className="flex flex-col gap-3">
          <Choice
            label={RULES.mode}
            options={
              draft.kind === 'window'
                ? [{ id: 'only', label: RULES.windowOnly }, { id: 'never', label: RULES.windowNever }]
                : [{ id: 'only', label: RULES.availableOnly }, { id: 'never', label: RULES.availableNever }]
            }
            value={p.mode === 'never' ? 'never' : 'only'}
            onChange={(mode) => setParams({ ...p, mode })}
          />
          <span className="text-sm font-medium text-slate-700">{RULES.times}</span>
          {windows.map((w, i) => {
            const setWindow = (next: RuleWindow) => setWindows(windows.map((x, j) => (j === i ? next : x)))
            return (
              <div key={i} className="flex flex-wrap items-end gap-3">
                <div className="w-44">
                  <label htmlFor={`${rule.id}-w${i}`} className={LABEL}>{RULES.day}</label>
                  <select
                    id={`${rule.id}-w${i}`}
                    className={`${FIELD} cursor-pointer`}
                    value={w.dayId ?? ''}
                    onChange={(e) => {
                      const { dayId: _old, ...rest } = w
                      void _old
                      setWindow(e.target.value ? { ...rest, dayId: e.target.value } : rest)
                    }}
                  >
                    <option value="">{RULES.everyDay}</option>
                    {setup.days.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </div>
                <div className="w-36"><TimeField label={RULES.from} value={w.startMin} onChange={(startMin) => setWindow({ ...w, startMin })} /></div>
                <div className="w-36"><TimeField label={RULES.to} value={w.endMin} onChange={(endMin) => setWindow({ ...w, endMin })} /></div>
                <IconButton label={RULES.removeTime} onClick={() => setWindows(windows.filter((_, j) => j !== i))} icon={<Trash2 className="size-4" aria-hidden />} />
              </div>
            )
          })}
          <AddButton
            onClick={() => {
              const last = windows[windows.length - 1]
              const range = setup.days[0]?.ranges[0]
              setWindows([...windows, last ? { ...last } : { startMin: range?.startMin ?? 540, endMin: range?.endMin ?? 900 }])
            }}
          >
            {RULES.addTime}
          </AddButton>
        </div>
      )}

      {draft.kind === 'spread' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label={RULES.spreadMaxPerDay} value={numText('maxPerDay')} onChange={(v) => setNum('maxPerDay', v)} min={1} />
          <NumberField label={RULES.spreadRepeats} value={numText('maxDaysWithRepeats')} onChange={(v) => setNum('maxDaysWithRepeats', v)} />
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={p.notConsecutiveDays === true}
              onChange={(e) => {
                const next = { ...p }
                if (e.target.checked) next.notConsecutiveDays = true
                else delete next.notConsecutiveDays
                setParams(next)
              }}
            />
            {RULES.spreadApart}
          </label>
        </div>
      )}

      {draft.kind === 'consecutive' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label={RULES.maxInRow} value={numText('maxInRow')} onChange={(v) => setNum('maxInRow', v)} min={1} />
          <NumberField label={RULES.gap} value={numText('breakMinutes')} onChange={(v) => setNum('breakMinutes', v)} hint={RULES.gapHint} min={1} />
        </div>
      )}

      {draft.kind === 'load' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label={RULES.loadMaxPerDay} value={numText('maxPerDay')} onChange={(v) => setNum('maxPerDay', v)} min={1} />
          <NumberField label={RULES.loadMaxPerWeek} value={numText('maxPerWeek')} onChange={(v) => setNum('maxPerWeek', v)} min={1} />
          <NumberField label={RULES.loadMaxDays} value={numText('maxDaysPerWeek')} onChange={(v) => setNum('maxDaysPerWeek', v)} min={1} />
          {withSpares && (
            <NumberField label={RULES.loadSpares} value={numText('maxSparesPerDay')} onChange={(v) => setNum('maxSparesPerDay', v)} hint={RULES.sparesHint} min={1} />
          )}
        </div>
      )}

      {draft.kind === 'same_time' && <p className={HINT}>{RULES.sameTimeHint}</p>}

      {draft.kind === 'order' && (
        <MultiPick
          label={RULES.orderFirst}
          options={before.options}
          stateOf={before.stateOf}
          onToggle={(name) => setParams({ ...p, beforeActivityIds: before.toggle(name) })}
          empty={copy.add.activities}
        />
      )}

      {draft.kind === 'avoid_after' && (
        breaks.length === 0 ? (
          <p className="text-sm text-slate-500">{RULES.noBreaks}</p>
        ) : (
          <div className="sm:max-w-sm">
            <label htmlFor={`${rule.id}-break`} className={LABEL}>{RULES.breakLabel}</label>
            <select id={`${rule.id}-break`} className={`${FIELD} cursor-pointer`} value={String(p.breakId ?? '')} onChange={(e) => setParams({ ...p, breakId: e.target.value })}>
              {!breaks.some((b) => b.id === p.breakId) && <option value="">{RULES.breakLabel}</option>}
              {breaks.map((b) => <option key={b.id} value={b.id}>{RULES.breakOption(b.label, timeSpan(b.startMin, b.endMin))}</option>)}
            </select>
          </div>
        )
      )}
    </EditorShell>
  )
}

'use client'

// The planner's Must and Prefer rules (GET/POST/PATCH/DELETE /schedule-planner/rules): each as a
// plain sentence with the planner's own names, a Must or Prefer chip that switches between the
// two, and edit and delete. The period rules (homeroom mornings, free windows) keep their own tab.

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { TrashIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import RuleEditor from '@/components/timetableGenerator/check/RuleEditor'
import { StrengthChip } from '@/components/timetableGenerator/check/RulesList'
import { AddButton, IconButton } from '@/components/timetableGenerator/check/ui'
import { RULES, TEMPLATE_COPY } from '@/components/timetableGenerator/copy'
import { errorMessage } from '@/components/timetableGenerator/service'
import {
  PLANNER_RULE_KINDS, plannerNamesSetup, plannerRuleProblem, plannerRuleSentence, toPlannerRuleInput, toSetupRule,
} from '@/lib/plannerRules'
import { newRule, sourceLine, toggleStrength } from '@/lib/timetable/rules'
import type { SetupRule } from '@/lib/timetable/types'
import { createPlannerRule, deletePlannerRule, listPlannerRules, updatePlannerRule } from '@/services/schedulePlannerService'
import type { PlannerConfig, PlannerRule } from '@/services/types/schedulePlanner'

const WORDS = {
  lead: 'Rules every timetable keeps. A Must is never broken; a Prefer is kept when it can be.',
  loading: 'Loading rules…',
  none: 'No rules yet. Add one here, or describe your school in words and they are filled in for you.',
  loadFailed: "The rules couldn't be loaded.",
  tryAgain: 'Try again',
  spares: 'Set spares a day on the teacher, in the Teachers tab.',
  periodRules: 'Homeroom mornings and free windows are in Period rules.',
  openPeriodRules: 'Open Period rules',
  deleteTitle: 'Delete this rule?',
  deleteBody: 'New timetables stop keeping it. Timetables you already made are not changed.',
  delete: 'Delete rule',
  cancel: 'Cancel',
}

const NEW_ID = '__new__'

interface RulesTabProps {
  config: PlannerConfig
  /** Shows the Period rules tab. */
  onOpenPeriodRules?: () => void
}

const RulesTab: React.FC<RulesTabProps> = ({ config, onOpenPeriodRules }) => {
  const names = useMemo(() => plannerNamesSetup(config), [config])
  const copy = TEMPLATE_COPY.school
  const [rules, setRules] = useState<PlannerRule[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState<SetupRule | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [rowError, setRowError] = useState<{ ruleId: string; message: string } | null>(null)
  const [deleting, setDeleting] = useState<PlannerRule | null>(null)
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const res = await listPlannerRules()
      setRules(res.data ?? [])
    } catch (err) {
      setLoadError(errorMessage(err) || WORDS.loadFailed)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const replace = (rule: PlannerRule) => setRules((list) => (list ?? []).map((r) => (r.ruleId === rule.ruleId ? rule : r)))

  const startNew = () => {
    setSaveError(null)
    setEditing(newRule('availability', names, NEW_ID))
  }

  const save = async (rule: SetupRule) => {
    if (working) return
    setWorking(true)
    setSaveError(null)
    try {
      const body = toPlannerRuleInput(rule)
      if (rule.id === NEW_ID) {
        const res = await createPlannerRule(body)
        setRules((list) => [...(list ?? []), res.data])
      } else {
        replace((await updatePlannerRule(rule.id, body)).data)
      }
      setEditing(null)
    } catch (err) {
      setSaveError(errorMessage(err))
    } finally {
      setWorking(false)
    }
  }

  const toggle = async (rule: PlannerRule) => {
    setRowError(null)
    const next = toggleStrength(toSetupRule(rule))
    try {
      replace((await updatePlannerRule(rule.ruleId, toPlannerRuleInput(next))).data)
    } catch (err) {
      setRowError({ ruleId: rule.ruleId, message: errorMessage(err) })
    }
  }

  const confirmDelete = async () => {
    if (!deleting || working) return
    setWorking(true)
    try {
      await deletePlannerRule(deleting.ruleId)
      setRules((list) => (list ?? []).filter((r) => r.ruleId !== deleting.ruleId))
      setDeleting(null)
    } catch (err) {
      setRowError({ ruleId: deleting.ruleId, message: errorMessage(err) })
      setDeleting(null)
    } finally {
      setWorking(false)
    }
  }

  const editor = editing && (
    <div className="flex flex-col gap-2">
      <RuleEditor
        key={editing.id}
        setup={names}
        copy={copy}
        rule={editing}
        kinds={PLANNER_RULE_KINDS}
        withSpares={false}
        check={(r) => (plannerRuleProblem(r) === 'sparesOnTeacher' ? WORDS.spares : null)}
        onSave={(r) => void save(r)}
        onCancel={() => {
          setEditing(null)
          setSaveError(null)
        }}
      />
      {saveError && <p role="alert" className="text-sm text-rose-700">{saveError}</p>}
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">{WORDS.lead}</p>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-slate-600">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px] bg-accent" />{RULES.legendMust}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-[3px] border-[1.5px] border-accent" />{RULES.legendPrefer}</span>
      </div>

      {loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{loadError}</span>
          <button type="button" onClick={() => void load()} className="cursor-pointer font-medium underline">{WORDS.tryAgain}</button>
        </div>
      ) : rules === null ? (
        <p className="text-sm text-slate-500">{WORDS.loading}</p>
      ) : (
        <>
          {rules.length === 0 && !editing && <p className="text-sm text-slate-500">{WORDS.none}</p>}
          <ul className="flex flex-col">
            {rules.map((rule) => {
              const setupRule = toSetupRule(rule)
              const sentence = plannerRuleSentence(rule, names)
              if (editing && editing.id === rule.ruleId) {
                return <li key={rule.ruleId} className="border-t border-slate-100 py-3">{editor}</li>
              }
              return (
                <li key={rule.ruleId} className="flex flex-col gap-1 border-t border-slate-100 py-3">
                  <div className="flex items-start gap-3.5">
                    <StrengthChip rule={setupRule} about={sentence} onToggle={() => void toggle(rule)} />
                    <div className="flex min-w-0 flex-auto flex-col gap-0.5">
                      <span className="text-[15px] font-medium leading-snug text-slate-900">{sentence}</span>
                      <span className="text-[13px] leading-snug text-slate-500">{sourceLine(setupRule.source)}</span>
                    </div>
                    <IconButton
                      label={RULES.editRule(sentence)}
                      onClick={() => {
                        setSaveError(null)
                        setEditing(setupRule)
                      }}
                      icon={<Pencil className="size-4" aria-hidden />}
                    />
                    <IconButton label={RULES.deleteRule(sentence)} onClick={() => setDeleting(rule)} icon={<Trash2 className="size-4" aria-hidden />} />
                  </div>
                  {rowError?.ruleId === rule.ruleId && <p role="alert" className="pl-[106px] text-sm text-rose-700">{rowError.message}</p>}
                </li>
              )
            })}
          </ul>
          {editing?.id === NEW_ID ? editor : !editing && <AddButton onClick={startNew}>{RULES.add}</AddButton>}
        </>
      )}

      <p className="border-t border-slate-100 pt-3 text-sm text-slate-500">
        {WORDS.periodRules}{' '}
        {onOpenPeriodRules && (
          <button type="button" onClick={onOpenPeriodRules} className="cursor-pointer font-medium text-accent hover:underline">
            {WORDS.openPeriodRules}
          </button>
        )}
      </p>

      <Modal isOpen={Boolean(deleting)} onClose={() => setDeleting(null)} style="w-full max-w-md">
        <ModalHeader title={WORDS.deleteTitle} subtitle={deleting ? plannerRuleSentence(deleting, names) : undefined} icon={TrashIcon} tone="danger" />
        <ModalBody>
          <ConfirmBody>{WORDS.deleteBody}</ConfirmBody>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setDeleting(null)}>{WORDS.cancel}</Button>
          <Button variant="danger" loading={working} onClick={() => void confirmDelete()}>{WORDS.delete}</Button>
        </ModalFooter>
      </Modal>
    </div>
  )
}

export default RulesTab

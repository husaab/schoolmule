'use client'
// Another plan, or paying by the year instead: pick it, see what Stripe charges
// for it today and next, and only then confirm. The amounts are the server's;
// if they change in between, the new ones are shown and asked about again.

import { useRef, useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import { planPrice, planRange } from '@/lib/billing'
import { billingFailure, changeOptions, isCurrentChoice, newAmounts, previewRows, previewWords, type BillingFailure } from '@/lib/billingManage'
import { previewPlan } from '@/services/billingService'
import type { BillingDetails, BillingInterval, PlanKey, PlanPreview } from '@/services/types/billing'
import { Problem } from './BillingSection'
import { usePress } from './usePress'

const INTERVALS = [{ id: 'month', label: 'Monthly' }, { id: 'year', label: 'Annual' }] as const

type Look = { step: 'none' | 'working' } | { step: 'ready'; preview: PlanPreview } | { step: 'refused'; failure: BillingFailure }

/** What confirming costs, in words, and what it is made of. */
export function PreviewCost({ preview, billing }: { preview: PlanPreview; billing: BillingDetails }) {
  const { today, next } = previewWords(preview, billing, new Date())
  const rows = previewRows(preview)
  return (
    <div className="space-y-3 rounded-xl bg-fill px-4 py-3">
      <p className="text-sm font-medium text-slate-900">{today} {next}</p>
      {rows.length > 0 && (
        <dl className="space-y-1.5 text-sm text-slate-600">
          {rows.map((row, i) => (
            <div key={i} className={`flex justify-between gap-4 ${row.total ? 'border-t border-line pt-1.5 font-medium text-slate-900' : ''}`}>
              <dt className="min-w-0">{row.label}</dt>
              <dd className="shrink-0 tabular-nums">{row.amount}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

interface ChangePlanProps {
  billing: BillingDetails
  onClose: () => void
  /** Makes the change for the amounts in it. Fails as the server does. */
  onConfirm: (preview: PlanPreview) => Promise<void>
  onFix: (fix: 'card' | 'details') => void
  /** The page is behind. */
  onStale: () => void
}

export default function ChangePlanModal({ billing, onClose, onConfirm, onFix, onStale }: ChangePlanProps) {
  const [plan, setPlan] = useState<PlanKey | null>(billing.plan)
  const [interval, setInterval] = useState<BillingInterval>(billing.interval ?? 'month')
  const [look, setLook] = useState<Look>({ step: 'none' })
  const asked = useRef(0)
  const { busy, failure, run, clear } = usePress<'change'>()
  const working = busy !== null

  const choose = async (key: PlanKey | null, often: BillingInterval) => {
    const mine = ++asked.current
    setPlan(key)
    setInterval(often)
    clear()
    if (key === null || isCurrentChoice(billing, key, often)) return setLook({ step: 'none' })
    setLook({ step: 'working' })
    try {
      const preview = await previewPlan({ plan: key, interval: often })
      if (mine === asked.current) setLook({ step: 'ready', preview })
    } catch (err) {
      if (mine !== asked.current) return
      const refused = billingFailure(err, 'preview')
      setLook({ step: 'refused', failure: refused })
      if (refused.stale) onStale()
    }
  }

  const confirm = () => {
    if (look.step !== 'ready') return
    void run('change', 'change', async () => {
      try {
        await onConfirm(look.preview)
      } catch (err) {
        const fresh = newAmounts(err)
        if (fresh) setLook({ step: 'ready', preview: fresh })
        else if (billingFailure(err, 'change').stale) onStale()
        throw err
      }
    })
  }

  return (
    <Modal isOpen onClose={() => { if (!working) onClose() }} size="lg" fullScreenOnMobile closeOnEscape ariaLabel="Change plan">
      <ModalHeader title="Change plan" subtitle="You see what it costs before you confirm." />
      <ModalBody>
        <Segmented label="How often to pay" options={INTERVALS} value={interval} onChange={(often) => void choose(plan, often)} disabled={working} className="w-full" />
        <fieldset disabled={working}>
          <legend className="sr-only">Plan</legend>
          <div className="space-y-2">
            {changeOptions(billing).map((option) => {
              const on = option.key === plan
              return (
                <label key={option.key} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${on ? 'border-accent bg-accent-soft' : 'border-line hover:bg-fill'}`}>
                  <input type="radio" name="plan" value={option.key} checked={on} onChange={() => void choose(option.key, interval)} className="h-4 w-4 shrink-0 accent-[var(--color-accent)] focus:outline-none" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-medium text-slate-900">{option.key === 'custom' ? 'Custom plan' : option.name}</span>
                    <span className="text-slate-600">{option.key === 'custom' ? 'The price we agreed on with your school' : planRange(option)}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm">
                    <span className="block font-medium tabular-nums text-slate-900">{planPrice(option, interval)}</span>
                    {isCurrentChoice(billing, option.key, interval) && <span className="text-slate-600">Your plan now</span>}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
        <div aria-live="polite" className="space-y-3">
          {look.step === 'none' && <p className="text-sm text-slate-500">Pick another plan, or another way to pay, to see what it costs. Prices are plus applicable taxes.</p>}
          {look.step === 'working' && <p className="text-sm text-slate-500">Working out what it costs…</p>}
          {look.step === 'ready' && <PreviewCost preview={look.preview} billing={billing} />}
          {look.step === 'refused' && <Problem failure={look.failure} onFix={onFix} />}
        </div>
        {failure && <Problem failure={failure} onFix={onFix} />}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" disabled={working} onClick={onClose}>Not now</Button>
        <Button type="button" loading={working} disabled={look.step !== 'ready'} onClick={confirm}>Confirm change</Button>
      </ModalFooter>
    </Modal>
  )
}

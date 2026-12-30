// src/components/observe/schools/SchoolBillingModal.tsx
// Observe → Schools → Plan: three things the owner can do about what a school
// pays, each a small dialog that says what will happen before it does: a
// longer trial, never paying, and a monthly price of its own.
'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { CreditCardIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, Field, inputClass, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { CUSTOM_PRICE_RANGE, TRIAL_DAYS_MAX, billingDay, centsFromDollars, chargedLine, customAnnualCents, formatPrice, planPrice, trialEndAfter } from '@/lib/billing'
import { isApiError } from '@/services/apiClient'
import { extendTrial, setBillingExempt, setCustomPrice } from '@/services/observeSchoolsService'
import type { ObserveSchoolBilling } from '@/services/types/billing'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

export type SchoolBillingAction = 'trial' | 'exempt' | 'price'

interface BodyProps {
  school: ObserveSchool
  billing: ObserveSchoolBilling
  onClose: () => void
  onChanged: () => void
}

/** Stripe has a subscription for it, and goes on charging its card. */
const pays = ({ plan }: ObserveSchoolBilling) => plan !== null

const failureOf = (err: unknown): string => {
  // It chose a plan since this list was read.
  if (isApiError(err) && err.code === 'HAS_SUBSCRIPTION') return "This school has a plan, so its trial can't be extended here."
  return err instanceof Error && err.message ? err.message : "It couldn't be saved. Try again."
}

/** Runs one change: busy while it does, a toast either way, and the dialog closes only when it worked. */
function useChange({ onClose, onChanged }: Pick<BodyProps, 'onClose' | 'onChanged'>) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [saving, setSaving] = useState(false)
  const run = async (call: () => Promise<unknown>, done: string) => {
    setSaving(true)
    try {
      await call()
      notify(done, 'success')
      onChanged()
      onClose()
    } catch (err) {
      notify(failureOf(err), 'error')
      setSaving(false)
    }
  }
  return { saving, run }
}

const Form = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => (
  <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>{children}</form>
)

function TrialBody({ school, billing, onClose, onChanged }: BodyProps) {
  const { saving, run } = useChange({ onClose, onChanged })
  const [days, setDays] = useState('14')
  const [now] = useState(() => new Date())
  const ends = trialEndAfter(billing.trialEndsAt, days.trim() === '' ? Number.NaN : Number(days), now)
  const until = ends && billingDay(ends, now)
  const over = !billing.trialEndsAt || new Date(billing.trialEndsAt) <= now

  return (
    <Form onSubmit={() => { if (ends) void run(() => extendTrial(school.code, Number(days)), `${school.name}'s trial ends ${until}`) }}>
      <ModalHeader title="Extend trial" subtitle={school.name} />
      <ModalBody>
        <Field label="Days to add" htmlFor="trial-days" hint={`From 1 to ${TRIAL_DAYS_MAX}. ${over ? 'The trial is over, so they count from today.' : 'They count from the day the trial ends now.'}`}>
          <input id="trial-days" type="number" inputMode="numeric" min={1} max={TRIAL_DAYS_MAX} step={1} value={days} onChange={(e) => setDays(e.target.value)} className={inputClass} aria-invalid={!ends} />
        </Field>
        {until
          ? <ConfirmBody>The free trial will end {until}. {billing.state === 'read_only' && 'The school can make changes again at once.'}</ConfirmBody>
          : <p role="alert" className="text-sm text-rose-600">Enter whole days, from 1 to {TRIAL_DAYS_MAX}.</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={!ends}>Extend trial</Button>
      </ModalFooter>
    </Form>
  )
}

function ExemptBody({ school, billing, onClose, onChanged }: BodyProps) {
  const { saving, run } = useChange({ onClose, onChanged })
  const [now] = useState(() => new Date())
  const { exempt, trialEndsAt } = billing
  const trialOver = !trialEndsAt || new Date(trialEndsAt) <= now

  // The server refuses it: SchoolMule would call the school free while its card is charged.
  if (!exempt && pays(billing)) {
    return (
      <>
        <ModalHeader title="It is paying now" subtitle={school.name} icon={CreditCardIcon} tone="warning" />
        <ModalBody>
          <ConfirmBody>Cancel its plan in Stripe first, or its card goes on being charged. Then you can make it exempt.</ConfirmBody>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
        </ModalFooter>
      </>
    )
  }

  return (
    <Form onSubmit={() => void run(() => setBillingExempt(school.code, !exempt), exempt ? `${school.name} is no longer exempt` : `${school.name} never pays`)}>
      <ModalHeader title={exempt ? 'End the exemption?' : 'Make it exempt?'} subtitle={school.name} icon={CreditCardIcon} tone="warning" />
      <ModalBody>
        {exempt ? (
          <ConfirmBody
            tone="warning"
            consequences={trialOver ? {
              title: 'Its free trial is over',
              items: ['It is asked to choose a plan', 'It can become read-only straight away. To give it time, extend its trial right after'],
            } : undefined}
          >
            The school goes back to its trial and plans, like any school that signed itself up.
          </ConfirmBody>
        ) : (
          <ConfirmBody>
            The school keeps everything and is never asked to pay. Its trial, its notices and its Plan and billing page go away.
          </ConfirmBody>
        )}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant={exempt ? 'warning' : 'primary'} loading={saving}>{exempt ? 'End the exemption' : 'Make it exempt'}</Button>
      </ModalFooter>
    </Form>
  )
}

function PriceBody({ school, billing, onClose, onChanged }: BodyProps) {
  const { saving, run } = useChange({ onClose, onChanged })
  const current = billing.customMonthlyCents
  const [typed, setTyped] = useState(current === null ? '' : formatPrice(current).slice(1))
  const cents = centsFromDollars(typed)
  const price = cents === null ? null : planPrice({ monthlyCents: cents, annualCents: customAnnualCents(cents) }, 'month')
  const paying = chargedLine(billing.charged)

  return (
    <Form onSubmit={() => { if (cents !== null && cents !== current) void run(() => setCustomPrice(school.code, cents), `${school.name}'s price is ${price}`) }}>
      <ModalHeader title="Monthly price" subtitle={school.name} />
      <ModalBody>
        <Field label="Dollars a month (CAD)" htmlFor="custom-price" hint={`${CUSTOM_PRICE_RANGE}, before taxes.`}>
          <input id="custom-price" inputMode="decimal" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className={inputClass} aria-invalid={typed !== '' && cents === null} />
        </Field>
        {typed !== '' && cents === null && <p role="alert" className="text-sm text-rose-600">{CUSTOM_PRICE_RANGE}, like 420 or 420.50.</p>}
        {pays(billing) ? (
          <ConfirmBody
            tone="warning"
            consequences={{
              title: 'It has a subscription now',
              items: [`That one stays as it is${paying ? `, at ${paying}` : ''}`, 'To move the school to this price, change the subscription in Stripe'],
            }}
          >
            This price is for a new subscription{cents === null ? '' : `: ${price}, or ${formatPrice(customAnnualCents(cents))} a year`}. It does not change the current one.
          </ConfirmBody>
        ) : (
          <ConfirmBody>
            {cents === null
              ? 'The school sees this price on its Plan and billing page and pays it by card.'
              : `The school can choose ${price}, or ${formatPrice(customAnnualCents(cents))} a year.`}
          </ConfirmBody>
        )}
      </ModalBody>
      <ModalFooter>
        {current !== null && (
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            className="mr-auto"
            onClick={() => void run(() => setCustomPrice(school.code, null), `${school.name} has no price of its own now`)}
          >
            Clear the price
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={cents === null || cents === current}>Set price</Button>
      </ModalFooter>
    </Form>
  )
}

const BODIES = { trial: TrialBody, exempt: ExemptBody, price: PriceBody }
const NAMES: Record<SchoolBillingAction, string> = { trial: 'Extend trial', exempt: 'Billing exemption', price: 'Monthly price' }

export default function SchoolBillingModal({ open, onClose, onChanged }: { open: { school: ObserveSchool; action: SchoolBillingAction } | null; onClose: () => void; onChanged: () => void }) {
  // The last one stays drawn while the dialog closes.
  const [last, setLast] = useState(open)
  if (open && open !== last) setLast(open)
  const shown = open ?? last
  const Body = shown && BODIES[shown.action]
  return (
    <Modal isOpen={open !== null} onClose={onClose} closeOnEscape ariaLabel={shown ? NAMES[shown.action] : 'Plan'} style="w-full max-w-md">
      {Body && shown.school.billing && <Body key={`${shown.school.code}:${shown.action}`} school={shown.school} billing={shown.school.billing} onClose={onClose} onChanged={onChanged} />}
    </Modal>
  )
}

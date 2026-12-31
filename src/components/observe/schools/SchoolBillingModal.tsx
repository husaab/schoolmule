// src/components/observe/schools/SchoolBillingModal.tsx
// Observe → Schools → Plan: what the owner can do about what a school pays (a
// school from before plans: AgreedBillingForms), each
// a small dialog that says what will happen before it does: a longer trial,
// never paying, a monthly price of its own, and forgetting its Stripe customer.
'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { CreditCardIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, Field, inputClass, ModalBody, ModalHeader } from '@/components/shared/modalKit'
import { CUSTOM_PRICE_RANGE, TRIAL_DAYS_MAX, centsFromDollars, chargedLine, customAnnualCents, dayText, formatPrice, planPrice, priceProblem, trialEndAfter } from '@/lib/billing'
import { isApiError } from '@/services/apiClient'
import { extendTrial, forgetStripeCustomer, setBillingExempt, setCustomPrice } from '@/services/observeSchoolsService'
import type { ObserveSchoolBilling } from '@/services/types/billing'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { End, EnforceForm, ScheduleForm, StartBillingForm, StopBillingForm } from './AgreedBillingForms'
import { useSaving, wordsOf, type SavingProps } from './saving'

export type SchoolBillingAction = 'trial' | 'exempt' | 'price' | 'forget' | 'start' | 'schedule' | 'stop' | 'enforce'

interface BodyProps extends SavingProps {
  school: ObserveSchool
  billing: ObserveSchoolBilling
}

/** Stripe has a subscription for it, and goes on charging its card. */
const pays = ({ plan }: ObserveSchoolBilling) => plan !== null

/** `hasPlan`: what a subscription Stripe still has means for this one. */
const failureOf = (err: unknown, hasPlan: string): string => (isApiError(err) && err.code === 'HAS_SUBSCRIPTION' ? hasPlan : wordsOf(err))

const Form = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => (
  <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>{children}</form>
)

function TrialBody({ school, billing, ...dialog }: BodyProps) {
  // It can have chosen a plan since this list was read.
  const { saving, problem, run } = useSaving(dialog, (err) => failureOf(err, "This school has a plan, so its trial can't be extended here."))
  const [days, setDays] = useState('14')
  const [now] = useState(() => new Date())
  const ends = trialEndAfter(billing.trialEndsAt, days.trim() === '' ? Number.NaN : Number(days), now)
  const until = ends && dayText(ends, now)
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
      <End problem={problem}>
        <Button type="button" variant="secondary" disabled={saving} onClick={dialog.onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={!ends}>Extend trial</Button>
      </End>
    </Form>
  )
}

/** A school from before plans: whether billing can ever be started for it. Nothing changes for the school. */
export function NeverBilledBody({ school, billing, ...dialog }: BodyProps) {
  const { saving, problem, run } = useSaving(dialog)
  const { exempt } = billing
  return (
    <Form onSubmit={() => void run(() => setBillingExempt(school.code, !exempt), exempt ? `${school.name} can be billed` : `${school.name} is never billed`)}>
      <ModalHeader title={exempt ? 'Turn off “never billed”?' : 'Mark as never billed?'} subtitle={school.name} />
      <ModalBody>
        <ConfirmBody>
          {exempt
            ? 'Nothing changes for the school: it still pays nothing. You can start billing it after this.'
            : 'This school pays nothing. Billing can’t be started for it, also not by mistake, until you turn this off. Nothing changes for the school.'}
        </ConfirmBody>
      </ModalBody>
      <End problem={problem}>
        <Button type="button" variant="secondary" disabled={saving} onClick={dialog.onClose}>Cancel</Button>
        <Button type="submit" loading={saving}>{exempt ? 'Turn it off' : 'Never bill this school'}</Button>
      </End>
    </Form>
  )
}

const ExemptBody = (props: BodyProps) => (props.school.origin === 'self_serve' ? <ExemptionBody {...props} /> : <NeverBilledBody {...props} />)

function ExemptionBody({ school, billing, ...dialog }: BodyProps) {
  const { saving, problem, run } = useSaving(dialog)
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
        <End problem={null}>
          <Button type="button" variant="secondary" onClick={dialog.onClose}>Close</Button>
        </End>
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
      <End problem={problem}>
        <Button type="button" variant="secondary" disabled={saving} onClick={dialog.onClose}>Cancel</Button>
        <Button type="submit" variant={exempt ? 'warning' : 'primary'} loading={saving}>{exempt ? 'End the exemption' : 'Make it exempt'}</Button>
      </End>
    </Form>
  )
}

function PriceBody({ school, billing, ...dialog }: BodyProps) {
  const { saving, problem, run } = useSaving(dialog)
  const current = billing.customMonthlyCents
  const [typed, setTyped] = useState(current === null ? '' : formatPrice(current).slice(1))
  const cents = centsFromDollars(typed)
  const wrong = typed === '' ? null : priceProblem(typed)
  const price = cents === null ? null : planPrice({ monthlyCents: cents, annualCents: customAnnualCents(cents) }, 'month')
  const paying = chargedLine(billing.charged)

  return (
    <Form onSubmit={() => { if (cents !== null && cents !== current) void run(() => setCustomPrice(school.code, cents), `${school.name}'s price is ${price}`) }}>
      <ModalHeader title="Monthly price" subtitle={school.name} />
      <ModalBody>
        <Field label="Dollars a month (CAD)" htmlFor="custom-price" hint={`${CUSTOM_PRICE_RANGE}, before taxes.`}>
          <input id="custom-price" inputMode="decimal" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className={inputClass} aria-invalid={wrong !== null} />
        </Field>
        {wrong && <p role="alert" className="text-sm text-rose-600">{wrong}</p>}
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
      <End problem={problem}>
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
        <Button type="button" variant="secondary" disabled={saving} onClick={dialog.onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={cents === null || cents === current}>Set price</Button>
      </End>
    </Form>
  )
}

/** Asked for by typing the school's code: with a wrong key it would make a paying school look unpaid. */
export function ForgetBody({ school, billing, ...dialog }: BodyProps) {
  const { ownerSet } = billing
  const { saving, problem, run } = useSaving(dialog, (err) => failureOf(err, `Stripe still has a subscription for this school that it can charge. ${ownerSet ? 'Stop billing ends it.' : 'Cancel it in Stripe first.'}`))
  const [typed, setTyped] = useState('')
  const sure = typed.trim() === school.code

  return (
    <Form onSubmit={() => { if (sure) void run(() => forgetStripeCustomer(school.code), `${school.name}'s Stripe customer is forgotten`) }}>
      <ModalHeader title="Forget Stripe customer?" subtitle={school.name} icon={ExclamationTriangleIcon} tone="danger" />
      <ModalBody>
        <ConfirmBody
          consequences={{
            title: 'What SchoolMule forgets about it',
            items: ['Its customer and its subscription in Stripe', 'Its plan, what it is charged and when it renews', 'That it ever paid, and to when it is paid'],
          }}
        >
          Only use this when the Stripe key was wrong or the customer was made in test mode. If this school is paying, it will look unpaid.
        </ConfirmBody>
        <p className="text-sm text-slate-600">
          {ownerSet ? 'Its schedule stays, and the school is asked for a card again. To end its plan, use Stop billing instead.' : 'Its free trial, the price you set and an exemption stay.'} Nothing changes in Stripe.
        </p>
        <Field label={`Type ${school.code} to confirm`} htmlFor="forget-code">
          <input id="forget-code" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} className={inputClass} />
        </Field>
      </ModalBody>
      <End problem={problem}>
        <Button type="button" variant="secondary" disabled={saving} onClick={dialog.onClose}>Cancel</Button>
        <Button type="submit" variant="danger" loading={saving} disabled={!sure}>Forget Stripe customer</Button>
      </End>
    </Form>
  )
}

const BODIES = {
  trial: TrialBody, exempt: ExemptBody, price: PriceBody, forget: ForgetBody, start: StartBillingForm, schedule: ScheduleForm, stop: StopBillingForm, enforce: EnforceForm,
}
const NAMES: Record<SchoolBillingAction, string> = { trial: 'Extend trial', exempt: 'Billing exemption', price: 'Monthly price', forget: 'Forget Stripe customer',
  start: 'Start billing', schedule: 'Edit schedule', stop: 'Stop billing', enforce: 'Enforcement',
}

export default function SchoolBillingModal({ open, onClose, onChanged }: { open: { school: ObserveSchool; action: SchoolBillingAction } | null; onClose: () => void; onChanged: () => void }) {
  // The last one stays drawn while the dialog closes.
  const [last, setLast] = useState(open)
  if (open && open !== last) setLast(open)
  // While a change is made, nothing closes the dialog: a refusal has to be read.
  const [busy, setBusy] = useState(false)
  const shown = open ?? last
  const Body = shown && BODIES[shown.action]
  return (
    <Modal isOpen={open !== null} onClose={() => { if (!busy) onClose() }} closeOnEscape ariaLabel={shown ? NAMES[shown.action] : 'Plan'} style={`w-full ${shown?.action === 'start' || shown?.action === 'schedule' ? 'max-w-lg' : 'max-w-md'}`}>
      {Body && shown.school.billing && <Body key={`${shown.school.code}:${shown.action}`} school={shown.school} billing={shown.school.billing} onClose={onClose} onChanged={onChanged} onBusy={setBusy} />}
    </Modal>
  )
}

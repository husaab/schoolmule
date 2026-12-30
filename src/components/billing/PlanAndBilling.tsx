'use client'
// Admin Panel → School setup → Plan and billing: where the school's plan
// stands, in a sentence, then the plans to choose from, or the plan it has with
// its card, invoices and details. Everything is done here: Stripe's form for a
// card is drawn in the page (StripeForm), and nobody is sent to Stripe.

import { useEffect, useRef, useState } from 'react'
import { ArrowLeftIcon, CreditCardIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { headerButton } from '@/components/shell/PageHeader'
import { Button } from '@/components/shared/modalKit'
import EmptyState from '@/components/ui/EmptyState'
import { PLAN_NAMES, billingPageShows, billingSummary, hasSubscription, planPrice, type BillingSummary } from '@/lib/billing'
import { billingSections, formatAmount } from '@/lib/billingManage'
import { cancelPlan, changePlan, keepPlan, openCardForm, payNow, saveDetails, saveNewCard, startCheckout, startOver } from '@/services/billingService'
import type { BillingDetails, BillingInterval, PlanKey, PlanPreview } from '@/services/types/billing'
import { useUserStore } from '@/store/useUserStore'
import BillingSection, { Problem, Said } from './BillingSection'
import CancelPlanModal from './CancelPlanModal'
import ChangePlanModal from './ChangePlanModal'
import ContactDetails from './ContactDetails'
import CurrentPlan, { type PlanButton } from './CurrentPlan'
import Invoices from './Invoices'
import PaymentCard from './PaymentCard'
import PaymentDue from './PaymentDue'
import PlanPicker from './PlanPicker'
import StripeForm from './StripeForm'
import Unconfirmed from './Unconfirmed'
import { useBilling, type BillingView } from './useBilling'
import { usePress } from './usePress'

/** Back from a bank that made Stripe's form leave the page: `paid` from paying, `card` from a new card. */
export type CameBack = 'paid' | 'card' | null

const Spinner = ({ label }: { label: string }) => (
  <span role="status" aria-label={label} className="inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-200 border-t-accent" />
)

const studentsLine = ({ students }: BillingDetails): string =>
  students === 0 ? 'Your school has no students yet.' : `Your school has ${students} ${students === 1 ? 'student' : 'students'}.`

function Summary({ summary, children }: { summary: BillingSummary; children?: React.ReactNode }) {
  return (
    <div className="max-w-[68ch] space-y-1">
      <h2 className="font-display text-xl font-semibold leading-7 text-slate-900">{summary.title}</h2>
      {summary.text && <p className="text-sm text-slate-600">{summary.text}</p>}
      {children}
    </div>
  )
}

interface Paying {
  plan: PlanKey
  interval: BillingInterval
  secret: string
}

/** Stripe's form to pay for the plan that was chosen, in place of the plans. */
function PayHere({ billing, paying, onBack, onDone }: { billing: BillingDetails; paying: Paying; onBack: () => void; onDone: () => void }) {
  const { plan, interval, secret } = paying
  const title = useRef<HTMLHeadingElement>(null)
  // The plans they were looking at are gone: start them at the top of this.
  useEffect(() => { title.current?.focus() }, [])
  const listed = billing.plans.find((p) => p.key === plan)
  const price = listed && planPrice(listed, interval)
  return (
    <section aria-labelledby="pay-title" className="space-y-5">
      <div className="space-y-3">
        <button type="button" onClick={onBack} className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />Back to the plans
        </button>
        <div className="space-y-1">
          <h2 id="pay-title" ref={title} tabIndex={-1} className="font-display text-xl font-semibold leading-7 text-slate-900 focus:outline-none">
            {plan === 'custom' ? PLAN_NAMES.custom : `${PLAN_NAMES[plan]} plan`}
          </h2>
          {price && <p className="text-sm text-slate-600">{price}, plus applicable taxes. The form says what is charged today, and when.</p>}
        </div>
      </div>
      <StripeForm publishableKey={billing.publishableKey} clientSecret={secret} onDone={onDone} />
    </section>
  )
}

type PageButton = PlanKey | PlanButton | 'card' | 'pay-now' | 'details'
type Place = 'top' | 'plan' | 'card' | 'details'
const PLACE: Partial<Record<PageButton, Place>> = { card: 'card', 'pay-now': 'top', details: 'details', change: 'plan', cancel: 'plan', keep: 'plan', 'start-over': 'plan' }

const CARD_SAVED = 'Your new card is saved.'

function Ready({ billing, view }: { billing: BillingDetails; view: BillingView }) {
  const { after, reload, checkAgain, take, confirmPaid, settle } = view
  const { busy, failure, run, clear } = usePress<PageButton>()
  const [interval, setInterval] = useState<BillingInterval>(billing.interval ?? 'month')
  const [paying, setPaying] = useState<Paying | null>(null)
  const [cardSecret, setCardSecret] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'change' | 'cancel' | null>(null)
  const [editing, setEditing] = useState(false)
  const [said, setSaid] = useState<{ at: Place; text: string } | null>(null)
  const show = billingSections(billing)
  const subscribed = hasSubscription(billing)

  // The page shows something that isn't so any more, so it is read again.
  const outOfDate = failure?.stale === true
  useEffect(() => { if (outOfDate) reload() }, [outOfDate, reload])

  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const begin = () => {
    setSaid(null)
    clear()
    settle()
  }

  const choose = (plan: PlanKey) => {
    begin()
    void run(plan, 'pay', async () => setPaying({ plan, interval, secret: await startCheckout({ plan, interval }) }))
  }
  const updateCard = async () => {
    begin()
    setDialog(null)
    if (await run('card', 'card', async () => setCardSecret(await openCardForm()))) goTo('card')
  }
  const saveCard = async () => {
    setCardSecret(null)
    if (await run('card', 'save-card', () => take(saveNewCard))) setSaid({ at: 'card', text: CARD_SAVED })
  }
  const pay = async () => {
    begin()
    let paid = false
    if (await run('pay-now', 'pay-now', async () => { const now = await take(payNow); paid = now.enabled && now.openInvoice === null && now.state === 'active' })) {
      setSaid({ at: 'top', text: paid ? 'Thanks. Your payment went through.' : 'Your payment is on its way. This page will update.' })
    }
  }
  const press = async (button: PlanButton) => {
    begin()
    if (button === 'change' || button === 'cancel') return setDialog(button)
    const done = button === 'keep' ? await run('keep', 'keep', () => take(keepPlan)) : await run('start-over', 'start-over', () => take(startOver))
    if (done && button === 'keep') setSaid({ at: 'plan', text: 'Your plan goes on.' })
  }
  const change = async (preview: PlanPreview) => {
    await take(() => changePlan(preview))
    setDialog(null)
    const charged = preview.dueTodayCents > 0 ? ` ${formatAmount(preview.dueTodayCents)} was charged to your card.` : ''
    setSaid({ at: 'plan', text: `Your plan is changed.${charged}` })
  }
  const cancel = async () => {
    if (await run('cancel', 'cancel', () => take(cancelPlan))) {
      setDialog(null)
      setSaid({ at: subscribed ? 'plan' : 'top', text: 'Your plan is cancelled.' })
    }
  }
  const fix = (what: 'card' | 'details') => {
    if (what === 'card') return void updateCard()
    begin()
    setDialog(null)
    setEditing(true)
    goTo('details')
  }

  // Somebody else at the school paid, or ended the plan, while a form was open here: that form is done for.
  if (paying && !show.choose) setPaying(null)
  if (cardSecret && !show.card) setCardSecret(null)

  if (paying && show.choose) return <PayHere billing={billing} paying={paying} onBack={() => setPaying(null)} onDone={() => { setPaying(null); confirmPaid() }} />

  const at = (place: Place) => (
    <>
      {said?.at === place && <Said>{said.text}</Said>}
      {failure && PLACE[failure.at] === place && dialog === null && <Problem failure={failure} />}
    </>
  )
  // Cancelled at once: the plan's own part is gone, so it is said above the plans.
  const top = said && (said.at === 'top' || (said.at === 'plan' && !show.plan)) ? said.text : null
  const invoicesOf = [billing.state, billing.plan, billing.interval, billing.ending, billing.openInvoice?.amountCents, billing.creditCents, billing.currentPeriodEnd].join()

  return (
    <div className="space-y-8">
      {after === 'unconfirmed' && <Unconfirmed checkAgain={checkAgain} />}
      {after === 'paid' && !said && <div className="max-w-3xl"><Said>{billing.firstChargeOn ? 'Thanks. Your plan is set.' : 'Thanks. Your plan is active.'}</Said></div>}
      {top && <div className="max-w-3xl"><Said>{top}</Said></div>}
      <Summary summary={billingSummary(billing, new Date())}>
        {show.choose && <p className="text-sm text-slate-600">{studentsLine(billing)}</p>}
      </Summary>

      {!billing.stripeAnswered && (
        <div role="alert" className="flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="min-w-[14rem] flex-1">Some of this didn’t load: your card, what is due and your billing details.</p>
          <Button type="button" variant="secondary" onClick={reload}>Try again</Button>
        </div>
      )}
      {show.due && (
        <PaymentDue billing={billing} busy={busy} failure={failure?.at === 'pay-now' ? failure : null} onPay={() => void pay()} onUpdateCard={() => void updateCard()} />
      )}
      {show.choose && (
        <>
          {failure && !PLACE[failure.at] && <div className="max-w-3xl"><Problem failure={failure} /></div>}
          <PlanPicker billing={billing} interval={interval} onInterval={setInterval} busy={busy} onChoose={choose} />
        </>
      )}
      {show.plan && (
        <BillingSection id="plan" title="Your plan">
          <CurrentPlan billing={billing} busy={busy} onPress={(button) => void press(button)} />
          {at('plan')}
        </BillingSection>
      )}
      {show.card && (
        <BillingSection id="card" title="Payment method">
          <PaymentCard billing={billing} busy={busy} formSecret={cardSecret} onUpdate={() => void updateCard()} onClose={() => setCardSecret(null)} onDone={() => void saveCard()} />
          {at('card')}
          {after === 'card-saved' && !said && <Said>{CARD_SAVED}</Said>}
          {after === 'card-missed' && !said && !failure && <Problem failure={{ text: 'We didn’t get a new card. Try again.', fix: null, stale: false }} />}
        </BillingSection>
      )}
      {show.invoices && <BillingSection id="invoices" title="Invoices"><Invoices of={invoicesOf} /></BillingSection>}
      {show.details && (
        <BillingSection id="details" title="Billing details">
          <ContactDetails
            billing={billing}
            busy={busy}
            editing={editing}
            failure={failure?.at === 'details' ? failure : null}
            onEdit={() => { begin(); setEditing(true) }}
            onClose={() => { clear(); setEditing(false) }}
            onSave={async (details) => {
              begin()
              if (!(await run('details', 'details', () => take(() => saveDetails(details))))) return
              setEditing(false)
              setSaid({ at: 'details', text: 'Your billing details are saved.' })
            }}
          />
          {said?.at === 'details' && <Said>{said.text}</Said>}
        </BillingSection>
      )}

      {dialog === 'change' && <ChangePlanModal billing={billing} onClose={() => setDialog(null)} onConfirm={change} onFix={fix} onStale={reload} />}
      {dialog === 'cancel' && (
        <CancelPlanModal billing={billing} busy={busy === 'cancel'} failure={failure?.at === 'cancel' ? failure : null} onClose={() => { clear(); setDialog(null) }} onConfirm={() => void cancel()} />
      )}
    </div>
  )
}

export default function PlanAndBilling({ cameBack }: { cameBack: CameBack }) {
  const user = useUserStore((s) => s.user)
  // As the page was opened: the address is tidied right after.
  const [back] = useState(cameBack)
  const view = useBilling(back)
  const { billing, failed, after, reload } = view

  if (billing && !billingPageShows(user, billing)) {
    return <EmptyState icon={CreditCardIcon} title="There is no plan to manage here" description="Plans aren’t switched on for your school." />
  }
  if (after === 'confirming' && !failed) {
    return (
      <div role="status" className="flex max-w-[68ch] items-start gap-3">
        <span className="pt-1"><Spinner label="Waiting for the payment" /></span>
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold leading-7 text-slate-900">Your payment is being confirmed. This page will update.</h2>
          <p className="text-sm text-slate-600">It usually takes a few seconds.</p>
        </div>
      </div>
    )
  }
  if (billing?.enabled) return <Ready billing={billing} view={view} />
  if (failed) {
    return (
      <EmptyState
        icon={ExclamationTriangleIcon}
        title="Your plan didn’t load"
        description={back ? 'If you have just paid, your payment is safe. Try again in a moment.' : undefined}
        action={<button type="button" onClick={reload} className={headerButton}>Try again</button>}
      />
    )
  }
  return <div className="flex justify-center py-16"><Spinner label="Loading" /></div>
}

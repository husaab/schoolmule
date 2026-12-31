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
import { agreedSummary } from '@/lib/agreedPlan'
import { PLAN_NAMES, billingPageShows, billingSummary, planPrice, type BillingSummary } from '@/lib/billing'
import { billingFailure, billingSections, confirmingWords, doneWords, happened, type BillingFailure, type BillingSection, type Done, type LookedUp } from '@/lib/billingManage'
import { cancelPlan, changePlan, keepPlan, openCardForm, openSetUpForm, payNow, saveDetails, saveNewCard, startCheckout, startOver } from '@/services/billingService'
import type { Billing, BillingDetails, BillingInterval, PlanKey, PlanPreview } from '@/services/types/billing'
import { useUserStore } from '@/store/useUserStore'
import AgreedPlan, { TalkToUs } from './AgreedPlan'
import BillingSectionPart, { Problem, Said } from './BillingSection'
import CancelPlanModal from './CancelPlanModal'
import ChangePlanModal from './ChangePlanModal'
import ContactDetails from './ContactDetails'
import CurrentPlan, { type PlanButton } from './CurrentPlan'
import Invoices from './Invoices'
import PaymentCard from './PaymentCard'
import PaymentDue from './PaymentDue'
import PlanPicker from './PlanPicker'
import SetUpPayment from './SetUpPayment'
import StripeForm, { type FormSecret } from './StripeForm'
import Unconfirmed from './Unconfirmed'
import { useBilling, type BillingView } from './useBilling'
import { usePress } from './usePress'
import { useFocusOnMount } from './focus'

/** Back from a bank that made Stripe's form leave the page: `paid` from paying, `card` from a new card. */
export type CameBack = 'paid' | 'card' | null

const Spinner = ({ label }: { label: string }) => (
  <span role="status" aria-label={label} className="inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-200 border-t-accent" />
)

const studentsLine = ({ students }: BillingDetails): string =>
  students === 0 ? 'Your school has no students yet.' : `Your school has ${students} ${students === 1 ? 'student' : 'students'}.`

/** `focus`: it took the place of what had the focus (Stripe's form, or waiting for its news). */
function Summary({ summary, focus, children }: { summary: BillingSummary; focus: boolean; children?: React.ReactNode }) {
  const title = useFocusOnMount<HTMLHeadingElement>(focus)
  return (
    <div className="max-w-[68ch] space-y-1">
      <h2 ref={title} tabIndex={-1} className="font-display text-xl font-semibold leading-7 text-slate-900 focus:outline-none">{summary.title}</h2>
      {summary.text && <p className="text-sm text-slate-600">{summary.text}</p>}
      {children}
    </div>
  )
}

/** The form is done, and its news is on the way. */
function Confirming({ title }: { title: string }) {
  const heading = useFocusOnMount<HTMLHeadingElement>(true)
  return (
    <div role="status" className="flex max-w-[68ch] items-start gap-3">
      <span className="pt-1"><Spinner label="Waiting for the answer" /></span>
      <div className="space-y-1">
        <h2 ref={heading} tabIndex={-1} className="font-display text-xl font-semibold leading-7 text-slate-900 focus:outline-none">{title}</h2>
        <p className="text-sm text-slate-600">It usually takes a few seconds.</p>
      </div>
    </div>
  )
}

interface Paying {
  plan: PlanKey
  interval: BillingInterval
  form: FormSecret
}

interface PayHereProps {
  billing: BillingDetails
  paying: Paying
  busy: boolean
  failure: BillingFailure | null
  onBack: () => void
  onDone: () => void
  onAgain: () => void
}

/** Stripe's form to pay for the plan that was chosen, in place of the plans. */
function PayHere({ billing, paying, busy, failure, onBack, onDone, onAgain }: PayHereProps) {
  const { plan, interval, form } = paying
  // The plans they were looking at are gone: start them at the top of this.
  const title = useFocusOnMount<HTMLHeadingElement>(true)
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
      {failure && <Problem failure={failure} />}
      <StripeForm key={form.n} what="pay" publishableKey={billing.publishableKey} clientSecret={form.secret} onDone={onDone} onAgain={onAgain} busy={busy} />
    </section>
  )
}

type PageButton = PlanKey | PlanButton | 'set-up' | 'card' | 'pay-now' | 'details'
type Place = BillingSection | 'top'
/** The part of the page a button is in, for what came of pressing it. */
const PART: Record<PageButton, BillingSection> = {
  small: 'choose', medium: 'choose', large: 'choose', custom: 'choose', change: 'plan', cancel: 'plan', keep: 'plan', 'start-over': 'plan', 'set-up': 'setUp', card: 'card', 'pay-now': 'due', details: 'details',
}

export function Ready({ billing, view }: { billing: BillingDetails; view: BillingView }) {
  const { after, back, reload, checkAgain, take, takeSurely, confirmPaid, settle } = view
  const { busy, failure: refused, run, clear } = usePress<PageButton>(billing.ownerSet)
  // Or why the form that a bank made leave the page came to nothing.
  const failure = refused ?? (back && 'failure' in back ? { ...back.failure, at: back.at } : null)
  const [interval, setInterval] = useState<BillingInterval>(billing.interval ?? 'month')
  const [paying, setPaying] = useState<Paying | null>(null)
  // For another card, or for the first one of an agreed plan.
  const [cardForm, setCardForm] = useState<FormSecret | null>(null)
  const forms = useRef(0)
  // The form to pay was closed: the page is back in its place.
  const [cameOut, setCameOut] = useState(false)
  const [dialog, setDialog] = useState<'change' | 'cancel' | null>(null)
  const [editing, setEditing] = useState(failure?.fix === 'details')
  const [done, setDone] = useState<Done | null>(null)
  const show = billingSections(billing)

  // The page shows something that isn't so any more, so it is read again.
  const outOfDate = failure?.stale === true
  useEffect(() => { if (outOfDate) reload() }, [outOfDate, reload])

  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const begin = () => {
    setDone(null)
    clear()
    settle()
  }

  const choose = (plan: PlanKey, often: BillingInterval) => {
    begin()
    void run(plan, 'pay', async () => {
      const secret = await startCheckout({ plan, interval: often })
      setPaying({ plan, interval: often, form: { secret, n: ++forms.current } })
    })
  }
  const openForm = async (button: 'card' | 'set-up') => {
    begin()
    setDialog(null)
    const opened = await run(button, 'card', async () => {
      const secret = await (button === 'card' ? openCardForm() : openSetUpForm())
      setCardForm({ secret, n: ++forms.current })
    })
    if (opened) goTo(button)
  }
  const updateCard = () => openForm(show.setUp ? 'set-up' : 'card')
  const saveCard = async () => {
    setCardForm(null)
    const card = billing.stripeAnswered ? billing.paymentMethod : undefined
    if (await run('card', 'save-card', () => takeSurely('save-card', saveNewCard, { card }))) setDone({ what: 'card' })
  }
  /** Something whose answer matters: a lost one is looked up, and that is what is said. */
  const surely = async (press: LookedUp & PageButton, change: () => Promise<Billing>, what: (late: boolean) => Done | null) => {
    let late = false
    const was = await run(press, press, async () => { late = (await takeSurely(press, change)).late })
    if (was) setDone(what(late))
    return was
  }
  /** The first card of an agreed plan is in: that starts the plan. */
  const startPlan = async () => {
    setCardForm(null)
    await surely('set-up', async () => {
      try {
        return await saveNewCard()
      } catch (err) {
        // Tax can't be worked out without an address. Saving one starts the plan.
        if (billingFailure(err, 'set-up').fix === 'details') setEditing(true)
        throw err
      }
    }, () => ({ what: 'set-up' }))
  }
  const pay = () => {
    begin()
    void surely('pay-now', payNow, (late) => ({ what: 'settled', late }))
  }
  const press = (button: PlanButton) => {
    begin()
    if (button === 'change' || button === 'cancel') return setDialog(button)
    if (button === 'keep') void surely('keep', keepPlan, () => ({ what: 'kept' }))
    else void surely('start-over', startOver, () => null)
  }
  const change = async (preview: PlanPreview) => {
    const { plan, interval: often, dueTodayCents } = preview
    await takeSurely('change', () => changePlan(preview), { plan, interval: often })
    setDialog(null)
    setDone({ what: 'changed', plan, interval: often, chargedCents: dueTodayCents })
  }
  const cancel = async () => {
    if (await surely('cancel', cancelPlan, () => ({ what: 'cancelled' }))) setDialog(null)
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
  if (cardForm && !show.card && !show.setUp) setCardForm(null)

  if (paying && show.choose) {
    return (
      <PayHere
        billing={billing} paying={paying} busy={busy !== null} failure={failure}
        onBack={() => { setCameOut(true); setPaying(null) }}
        onDone={() => { setPaying(null); confirmPaid() }}
        onAgain={() => choose(paying.plan, paying.interval)}
      />
    )
  }

  // Since it failed, it was done after all: Stripe's own news about it came later.
  const cameTrue = failure !== null && (failure.at === 'pay-now' || failure.at === 'set-up') && happened(failure.at, billing)
  // What was done, for as long as it is so: the page is read again and again.
  const said = done ? doneWords(done, billing) : after === 'paid' ? doneWords({ what: 'started' }, billing) : back && 'done' in back ? doneWords(back.done, billing) : cameTrue && failure.at === 'set-up' ? doneWords({ what: 'set-up' }, billing) : null
  // Why a press came to nothing, in its own part of the page, or at the top once that is gone.
  const part = failure && PART[failure.at]
  const wrong = cameTrue ? null : failure
  const wrongAt: Place | null = !wrong || !part || dialog !== null ? null : show[part] ? part : 'top'
  const at = (place: Place) => (
    <>
      {said?.at === place && (
        <Said action={said.payNow && <Button type="button" loading={busy === 'pay-now'} disabled={busy !== null} onClick={pay}>Pay now</Button>}>{said.text}</Said>
      )}
      {wrong && wrongAt === place && <Problem failure={wrong} />}
    </>
  )
  const invoicesOf = [billing.state, billing.plan, billing.interval, billing.ending, billing.openInvoice?.amountCents, billing.creditCents, billing.currentPeriodEnd].join()

  return (
    <div className="space-y-8">
      {after === 'unconfirmed' && <Unconfirmed words={confirmingWords(billing).unconfirmed} checkAgain={checkAgain} />}
      {(said?.at === 'top' || wrongAt === 'top') && <div className="max-w-3xl space-y-4">{at('top')}</div>}
      <Summary summary={billing.ownerSet ? agreedSummary(billing, new Date()) : billingSummary(billing, new Date())} focus={cameOut || after === 'paid' || after === 'unconfirmed' || back !== null}>
        {show.choose && <p className="text-sm text-slate-600">{studentsLine(billing)}</p>}
      </Summary>

      {!billing.stripeAnswered && (
        <div role="alert" className="flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="min-w-[14rem] flex-1">Some of this didn’t load: your card, what is due and your billing details.</p>
          <Button type="button" variant="secondary" onClick={reload}>Try again</Button>
        </div>
      )}
      {show.due && <PaymentDue billing={billing} busy={busy} failure={wrongAt === 'due' ? wrong : null} onPay={pay} onUpdateCard={() => void updateCard()} />}
      {show.setUp && (
        <SetUpPayment
          billing={billing} busy={busy} form={cardForm} failure={wrongAt === 'setUp' ? wrong : null}
          onOpen={() => void openForm('set-up')} onClose={() => setCardForm(null)} onDone={() => void startPlan()} onFix={fix}
        />
      )}
      {show.setUp && <TalkToUs />}
      {show.choose && (
        <>
          {wrongAt === 'choose' && <div className="max-w-3xl">{at('choose')}</div>}
          <PlanPicker billing={billing} interval={interval} onInterval={setInterval} busy={busy} onChoose={(plan) => choose(plan, interval)} />
        </>
      )}
      {show.plan && (
        <BillingSectionPart id="plan" title="Your plan">
          {billing.ownerSet ? <AgreedPlan billing={billing} /> : <CurrentPlan billing={billing} busy={busy} onPress={press} />}
          {at('plan')}
        </BillingSectionPart>
      )}
      {show.card && (
        <BillingSectionPart id="card" title="Payment method">
          <PaymentCard billing={billing} busy={busy} form={cardForm} onUpdate={() => void updateCard()} onClose={() => setCardForm(null)} onDone={() => void saveCard()} />
          {at('card')}
        </BillingSectionPart>
      )}
      {show.invoices !== 'no' && <Invoices of={invoicesOf} ifAny={show.invoices === 'if-any'} ownerSet={billing.ownerSet} />}
      {show.details && (
        <BillingSectionPart id="details" title="Billing details">
          <ContactDetails
            billing={billing}
            busy={busy}
            editing={editing}
            failure={wrongAt === 'details' && editing ? wrong : null}
            onEdit={() => { begin(); setEditing(true) }}
            onClose={() => { clear(); setEditing(false) }}
            onSave={async (details) => {
              begin()
              const waited = show.setUp
              let started = false
              const saved = await run('details', 'details', async () => {
                const now = await take(() => saveDetails(details))
                started = waited && now.enabled && happened('set-up', now)
              })
              if (!saved) return
              setEditing(false)
              setDone({ what: started ? 'set-up' : 'details' })
            }}
          />
          {(said?.at === 'details' || !editing) && at('details')}
        </BillingSectionPart>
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
    return <EmptyState icon={CreditCardIcon} title="There is nothing here for your school." />
  }
  if ((after === 'returning' || after === 'confirming') && !failed) return <Confirming title={confirmingWords(billing, back ?? 'paid').title} />
  if (billing?.enabled) return <Ready billing={billing} view={view} />
  if (failed) {
    return (
      <EmptyState
        icon={ExclamationTriangleIcon}
        title="Your plan didn’t load"
        description={back ? 'If you have just finished the form, don’t fill it in again yet. Try again in a moment.' : undefined}
        action={<button type="button" onClick={reload} className={headerButton}>Try again</button>}
      />
    )
  }
  return <div className="flex justify-center py-16"><Spinner label="Loading" /></div>
}

'use client'
// The plan of a school that agreed its price with SchoolMule. It can't be
// changed or cancelled here, and none of our own prices are ever next to it.

import { nextChargeWords, taxWords, termsInWords } from '@/lib/agreedPlan'
import { formatAmount } from '@/lib/billingManage'
import { CONTACT_EMAIL } from '@/lib/marketing/site'
import type { BillingDetails } from '@/services/types/billing'
import { Row } from './BillingSection'

export const TalkToUs = () => (
  <p className="text-sm text-slate-600">
    To change or stop your plan, <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-accent-strong underline underline-offset-2">talk to us</a>.
  </p>
)

export default function AgreedPlan({ billing }: { billing: BillingDetails }) {
  const { terms, creditCents } = billing
  const next = nextChargeWords(billing, new Date())
  return (
    <>
      {terms && <p className="text-sm font-medium leading-6 text-slate-900">{termsInWords(terms, new Date(), taxWords(billing))}</p>}
      <dl>
        {next && <Row label="Next charge">{next}</Row>}
        <Row label="Paid">Every month on the 1st, by card</Row>
        {creditCents > 0 && <Row label="Credit">{formatAmount(creditCents)}, comes off your next charges</Row>}
      </dl>
      <TalkToUs />
    </>
  )
}

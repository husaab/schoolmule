// A change whose answer matters, and a form that a bank made leave the page:
// what is said is what the server knows, never a guess from a failure.
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { Billing, BillingDetails } from '@/services/types/billing'
import { backFromTheBank, surely } from './surely'

const OLD = { brand: 'visa', last4: '0341', expMonth: 12, expYear: 2034 }, NEW = { ...OLD, last4: '4242' }
const CAN = { setUpPayment: false, choosePlan: false, changePlan: true, cancel: true, resume: false, updateCard: true, payNow: false, editDetails: true }
const page = (over: Partial<BillingDetails> = {}): BillingDetails => ({
  enabled: true, state: 'active', plan: 'medium', interval: 'month', openInvoice: null, stripeAnswered: true, ownerSet: false, ending: false, cancelledBeforeStart: false, paymentMethod: OLD, can: CAN, ...over,
}) as BillingDetails
const invited = page({ state: 'invited', plan: null, ownerSet: true, paymentMethod: null, can: { ...CAN, setUpPayment: true, updateCard: false } })
const started = page({ plan: 'custom', ownerSet: true, paymentMethod: NEW })
const refused = (code: string, status = 409, message = 'The server’s words.') => new ApiError(message, { status, code })
const lost = new TypeError('Failed to fetch')

/** The server: what the page is at first, what saving the card does, and what the page is after it. */
const server = (first: Billing | null, save: Billing | Error, after: Billing | null = first) => {
  const read = vi.fn(async () => { if (!first) throw lost; return first })
  const take = vi.fn(async (): Promise<Billing> => { if (save instanceof Error) throw save; return save })
  const lookUntil = vi.fn(async () => after)
  return { read, take, lookUntil }
}

describe('surely', () => {
  it('an answer is an answer', async () => {
    const on = server(page(), page({ paymentMethod: NEW }))
    expect(await surely(on, 'pay-now', async () => page())).toEqual({ late: false })
    expect(on.lookUntil).not.toHaveBeenCalled()
    await expect(surely(server(page(), refused('CARD_DECLINED', 402)), 'pay-now', async () => page())).rejects.toMatchObject({ code: 'CARD_DECLINED' })
  })

  it('a lost one is looked up: done, not done, or nobody knows', async () => {
    expect(await surely(server(page(), lost, page()), 'pay-now', async () => page())).toEqual({ late: true })
    await expect(surely(server(page(), lost, page({ state: 'past_due' })), 'pay-now', async () => page())).rejects.toMatchObject({ failure: { text: expect.stringContaining("didn't go through") } })
    await expect(surely(server(page(), lost, null), 'pay-now', async () => page())).rejects.toBe(lost)
  })
})

describe('back from the bank', () => {
  it('from paying for a plan: what Stripe’s news says, and nothing about a card', async () => {
    for (const first of [page({ state: 'trial', plan: null }), null]) {
      const on = server(first, page())
      expect(await backFromTheBank('paid', on)).toEqual({ wait: true })
      expect(on.take).not.toHaveBeenCalled()
    }
  })

  it('from the first card of an agreed plan: saving it starts the plan', async () => {
    expect(await backFromTheBank('paid', server(invited, started))).toEqual({ done: { what: 'set-up' } })
    // Stripe's event came first, and it is set up already.
    const already = server(started, started)
    expect(await backFromTheBank('paid', already)).toEqual({ done: { what: 'set-up' } })
    expect(already.take).not.toHaveBeenCalled()
  })

  it('the first answer lost: asked again, so the card is still saved', async () => {
    const on = { ...server(null, started), lookUntil: vi.fn(async () => invited) }
    expect(await backFromTheBank('paid', on)).toEqual({ done: { what: 'set-up' } })
    expect(on.take).toHaveBeenCalledOnce()
  })

  it('the answer lost, or somebody at it: whether it is set up, not that there is no card', async () => {
    for (const err of [lost, refused('CHECKOUT_BUSY'), refused('OUTCOME_UNKNOWN', 502)]) {
      expect(await backFromTheBank('paid', server(invited, err, started)), String(err)).toEqual({ done: { what: 'set-up' } })
      const not = await backFromTheBank('paid', server(invited, err, invited))
      expect(not, String(err)).toMatchObject({ at: 'set-up', failure: { text: expect.stringContaining("We couldn't finish setting up payment.") } })
    }
    // Nobody answers at all.
    expect(await backFromTheBank('paid', server(invited, lost, null))).toMatchObject({ at: 'set-up', failure: { text: expect.stringContaining("we can't tell whether that went through") } })
  })

  it('without an address the tax can’t be worked out: that is what finishes it', async () => {
    expect(await backFromTheBank('paid', server(invited, refused('ADDRESS_NEEDED')))).toMatchObject({ at: 'set-up', failure: { text: "Add your school's billing address to finish.", fix: 'details' } })
  })

  it('from a new card, for a school of either kind', async () => {
    for (const ownerSet of [false, true]) {
      const before = page({ ownerSet }), after = page({ ownerSet, paymentMethod: NEW })
      expect(await backFromTheBank('card', server(before, after))).toEqual({ done: { what: 'card' } })
      expect(await backFromTheBank('card', server(before, lost, after))).toEqual({ done: { what: 'card' } })
      expect(await backFromTheBank('card', server(before, refused('CHECKOUT_BUSY'), before))).toMatchObject({ at: 'card', failure: { text: 'The card on file is your Visa ending in 0341. If that isn’t the new one, add it again.' } })
      // The server looked, and there is none: its words.
      expect(await backFromTheBank('card', server(before, refused('NO_NEW_CARD', 409, "We didn't get a new card. Try again.")))).toMatchObject({ at: 'card', failure: { text: "We didn't get a new card. Try again." } })
    }
  })

  it('a card that didn’t load before isn’t taken for a new one', async () => {
    const before = page({ stripeAnswered: false, paymentMethod: null })
    expect(await backFromTheBank('card', server(before, lost, page()))).toMatchObject({ at: 'card', failure: { text: expect.stringContaining('The card on file is your Visa ending in 0341.') } })
  })

  it('a card for an agreed plan that isn’t set up starts it, whichever form it came from', async () => {
    expect(await backFromTheBank('card', server(invited, started))).toEqual({ done: { what: 'set-up' } })
  })

  it('the words are the school’s own kind', async () => {
    const said = async (first: BillingDetails) => (await backFromTheBank('card', server(first, refused('NO_SUBSCRIPTION', 409, 'Your school has no plan yet. Choose one first.')))) as { failure: { text: string } }
    expect((await said(page({ ownerSet: true }))).failure.text).toBe("Your school's plan isn't active right now. Talk to us.")
    expect((await said(page())).failure.text).toBe('Your school has no plan yet. Choose one first.')
  })
})

// Stripe's form in our page, with a stand-in for Stripe.js: one at a time,
// taken down whatever happens, and "done" said once.
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Made = { options: { fetchClientSecret: () => Promise<string>; onComplete: () => void }; mount: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> }
let made: Made[] = []
let up = 0
let making: Promise<void> = Promise.resolve()
const loadStripe = vi.fn()
vi.mock('@stripe/stripe-js/pure', () => ({ loadStripe: (...args: unknown[]) => loadStripe(...args) }))

import { drawStripeForm } from './drawStripeForm'

const stripe = {
  createEmbeddedCheckoutPage: vi.fn(async (options: Made['options']) => {
    // What Stripe.js does when there are two.
    if (up > 0) throw new Error('You cannot have multiple Embedded Checkout objects.')
    up++
    await making
    const form: Made = { options, mount: vi.fn(), destroy: vi.fn(() => { up-- }) }
    made.push(form)
    return form
  }),
}
/** A box whose frame finishes loading when told to. */
const boxOf = () => {
  let load = () => {}
  const frame = { addEventListener: (_: string, fn: () => void) => { load = fn } }
  return { box: { querySelector: () => frame } as unknown as HTMLElement, loaded: () => load() }
}
const calls = () => ({ onOpen: vi.fn(), onDone: vi.fn(), onBlocked: vi.fn() })
const settle = () => new Promise((done) => { setTimeout(done, 0) })

beforeEach(() => {
  made = []
  up = 0
  making = Promise.resolve()
  loadStripe.mockReset().mockResolvedValue(stripe)
  stripe.createEmbeddedCheckoutPage.mockClear()
})

describe('drawStripeForm', () => {
  it('opens the form for the secret, and says when it can be seen', async () => {
    const { box, loaded } = boxOf()
    const on = calls()
    drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box, ...on })
    await settle()
    expect(loadStripe).toHaveBeenCalledWith('pk_test_x')
    expect(made[0].mount).toHaveBeenCalledWith(box)
    expect(await made[0].options.fetchClientSecret()).toBe('cs_1')
    expect(on.onOpen).not.toHaveBeenCalled()
    loaded()
    expect(on.onOpen).toHaveBeenCalledTimes(1)
  })

  it('done: the form goes, and it is said once', async () => {
    const on = calls()
    const close = drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box: boxOf().box, ...on })
    await settle()
    made[0].options.onComplete()
    made[0].options.onComplete()
    close()
    expect(on.onDone).toHaveBeenCalledTimes(1)
    expect(made[0].destroy).toHaveBeenCalledTimes(1)
  })

  it('closed: it goes, and nothing is said after that', async () => {
    const { box, loaded } = boxOf()
    const on = calls()
    const close = drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box, ...on })
    await settle()
    close()
    loaded()
    made[0].options.onComplete()
    expect(made[0].destroy).toHaveBeenCalledTimes(1)
    for (const said of Object.values(on)) expect(said).not.toHaveBeenCalled()
  })

  it('closed at once, as React does twice in development: Stripe is asked for one form', async () => {
    drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box: boxOf().box, ...calls() })()
    drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box: boxOf().box, ...calls() })
    await settle()
    expect(made).toHaveLength(1)
    expect(made[0].mount).toHaveBeenCalledTimes(1)
  })

  it('closed while Stripe was still making it, and another opened: the first is taken down before the second', async () => {
    let ready = () => {}
    making = new Promise((done) => { ready = done })
    const close = drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box: boxOf().box, ...calls() })
    await settle()
    close()
    const second = calls()
    drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_2', box: boxOf().box, ...second })
    ready()
    await settle()
    expect(made).toHaveLength(2)
    expect(made[0].mount).not.toHaveBeenCalled()
    expect(made[0].destroy).toHaveBeenCalledTimes(1)
    expect(made[1].mount).toHaveBeenCalledTimes(1)
    expect(second.onBlocked).not.toHaveBeenCalled()
  })

  it('blocked: said, and the next try is a fresh one', async () => {
    loadStripe.mockRejectedValueOnce(new Error('Failed to load Stripe.js'))
    const on = calls()
    drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box: boxOf().box, ...on })
    await settle()
    expect(on.onBlocked).toHaveBeenCalledTimes(1)
    drawStripeForm({ publishableKey: 'pk_test_x', clientSecret: 'cs_1', box: boxOf().box, ...calls() })
    await settle()
    expect(made).toHaveLength(1)
  })
})

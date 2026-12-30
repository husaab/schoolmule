// Stripe's form in our page, with a stand-in for Stripe.js and the page: one at
// a time, taken down whatever happens, "done" said once, and never waited for
// longer than twenty seconds.
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawStripeForm } from './drawStripeForm'
import { STRIPE_JS, forgetStripeJs } from './loadStripeJs'

type Made = { options: { fetchClientSecret: () => Promise<string>; onComplete: () => void }; mount: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> }
let made: Made[] = []
let up = 0
let making: Promise<void> = Promise.resolve()

const create = vi.fn(async (options: Made['options']) => {
  // What Stripe.js does when there are two.
  if (up > 0) throw new Error('You cannot have multiple Embedded Checkout objects.')
  up++
  await making
  const form: Made = { options, mount: vi.fn(), destroy: vi.fn(() => { up-- }) }
  made.push(form)
  return form
})
const Stripe = vi.fn(() => ({ createEmbeddedCheckoutPage: create }))

// The page: scripts that load, fail or hang.
type Script = { src: string; onload?: () => void; onerror?: () => void; remove: () => void }
let scripts: Script[] = []
let network: 'works' | 'refuses' | 'hangs' = 'works'
let hanging = new Set<string>()
const page = {
  createElement: () => ({ src: '', remove() { scripts = scripts.filter((s) => s !== (this as unknown as Script)) } }) as Script,
  querySelectorAll: () => [...scripts],
  head: {
    append: (script: Script) => {
      scripts.push(script)
      // As a browser does: one download for an address, also when what asked for it first is gone.
      if (network === 'hangs') hanging.add(script.src)
      if (hanging.has(script.src)) return
      const answer = network
      queueMicrotask(() => { if (answer === 'refuses') return script.onerror?.(); (window as unknown as { Stripe: unknown }).Stripe = Stripe; script.onload?.() })
    },
  },
}

/** A box with Stripe's frame in it: it finishes loading, and takes its real size, when told to. */
const boxOf = () => {
  let load = () => {}
  const frame = { offsetHeight: 620, addEventListener: (_: string, fn: () => void) => { load = fn } }
  return { box: { querySelector: () => frame } as unknown as HTMLElement, loaded: () => load(), resized: () => { frame.offsetHeight = 911 } }
}
const calls = () => ({ onOpen: vi.fn(), onDone: vi.fn(), onDoubt: vi.fn(), onBlocked: vi.fn() })
let open: (() => void)[] = []
const draw = (on = calls(), clientSecret = 'cs_1', at = boxOf()) => {
  const close = drawStripeForm({ publishableKey: 'pk_test_x', clientSecret, box: at.box, ...on })
  open.push(close)
  return { on, at, close }
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
  made = []
  up = 0
  making = Promise.resolve()
  scripts = []
  network = 'works'
  hanging = new Set()
  create.mockClear()
  Stripe.mockClear()
  vi.stubGlobal('window', {})
  vi.stubGlobal('document', page)
  forgetStripeJs()
})
// The page takes a form down before it draws another.
afterEach(async () => {
  open.forEach((close) => close())
  open = []
  await pass(0)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('Stripe.js is the version the package’s types are for', () => {
  const release = /RELEASE_TRAIN = '(\w+)'/.exec(readFileSync('node_modules/@stripe/stripe-js/dist/pure.js', 'utf8'))?.[1]
  expect(STRIPE_JS).toBe(`https://js.stripe.com/${release}/stripe.js`)
})

describe('drawStripeForm', () => {
  it('opens the form for the secret, and says when it can be seen', async () => {
    const { on, at } = draw()
    await pass(0)
    expect(scripts.map((s) => s.src.split('?')[0])).toEqual([STRIPE_JS])
    expect(Stripe).toHaveBeenCalledWith('pk_test_x')
    expect(made[0].mount).toHaveBeenCalledWith(at.box)
    expect(await made[0].options.fetchClientSecret()).toBe('cs_1')
    expect(on.onOpen).not.toHaveBeenCalled()
    at.loaded()
    expect(on.onOpen).toHaveBeenCalled()
  })

  it('done: the form goes, and it is said once', async () => {
    const { on, close } = draw()
    await pass(0)
    made[0].options.onComplete()
    made[0].options.onComplete()
    close()
    expect(on.onDone).toHaveBeenCalledTimes(1)
    expect(made[0].destroy).toHaveBeenCalledTimes(1)
  })

  it('closed: it goes, and nothing is said after that, however long', async () => {
    const { on, at, close } = draw()
    await pass(0)
    close()
    at.loaded()
    made[0].options.onComplete()
    await pass(60_000)
    expect(made[0].destroy).toHaveBeenCalledTimes(1)
    for (const said of Object.values(on)) expect(said).not.toHaveBeenCalled()
  })

  it('closed at once, as React does twice in development: Stripe is asked for one form', async () => {
    draw().close()
    draw()
    await pass(0)
    expect(made).toHaveLength(1)
    expect(made[0].mount).toHaveBeenCalledTimes(1)
  })

  it('closed while Stripe was still making it, and another opened: the first is taken down before the second', async () => {
    let ready = () => {}
    making = new Promise((done) => { ready = done })
    const first = draw()
    await pass(0)
    first.close()
    const second = draw(calls(), 'cs_2')
    ready()
    await pass(0)
    expect(made).toHaveLength(2)
    expect(made[0].mount).not.toHaveBeenCalled()
    expect(made[0].destroy).toHaveBeenCalledTimes(1)
    expect(made[1].mount).toHaveBeenCalledTimes(1)
    expect(second.on.onBlocked).not.toHaveBeenCalled()
  })

  it('refused by the network: said at once, and the next try is a fresh one', async () => {
    network = 'refuses'
    const { on } = draw()
    await pass(0)
    expect(on.onBlocked).toHaveBeenCalledWith('network')
    expect(scripts).toEqual([])
    network = 'works'
    draw()
    await pass(0)
    expect(made).toHaveLength(1)
  })

  it('a Stripe.js that never comes: given up after twenty seconds, and the next try doesn’t wait behind it', async () => {
    network = 'hangs'
    const { on } = draw()
    await pass(19_900)
    expect(on.onBlocked).not.toHaveBeenCalled()
    await pass(200)
    expect(on.onBlocked).toHaveBeenCalledWith('network')
    network = 'works'
    const next = draw()
    await pass(0)
    expect(made).toHaveLength(1)
    next.at.loaded()
    expect(next.on.onOpen).toHaveBeenCalled()
  })

  it('closed while it hangs: the next one isn’t held up either', async () => {
    network = 'hangs'
    const first = draw()
    await pass(1_000)
    first.close()
    const next = draw()
    await pass(20_100)
    expect(next.on.onBlocked).toHaveBeenCalledTimes(1)
  })

  it('a form that is never made: given up, with a new Stripe.js for the next try', async () => {
    making = new Promise(() => {})
    const { on } = draw()
    await pass(20_100)
    expect(on.onBlocked).toHaveBeenCalledWith('form')
    // A new Stripe.js knows nothing of the one that hangs.
    up = 0
    making = Promise.resolve()
    draw()
    await pass(0)
    expect(scripts).toHaveLength(1)
    expect(made).toHaveLength(1)
  })

  it('a frame that loads and stays empty, or says its secret is too old: doubted, and left where it is', async () => {
    const { on, at } = draw()
    await pass(0)
    at.loaded()
    await pass(20_100)
    expect(on.onDoubt).toHaveBeenCalledTimes(1)
    // It may be there after all: a form somebody is typing in is never taken away.
    expect(made[0].destroy).not.toHaveBeenCalled()
    at.resized()
    await pass(300)
    expect(on.onOpen).toHaveBeenCalledTimes(2)
  })

  it('one that took its size is never doubted', async () => {
    const { on, at } = draw()
    await pass(0)
    at.loaded()
    at.resized()
    await pass(60_000)
    expect(on.onDoubt).not.toHaveBeenCalled()
  })
})

// Stripe's own form drawn in a box of our page (embedded Checkout). The card is
// typed into Stripe's frame and never reaches SchoolMule. Apart from
// StripeForm.tsx so that it can be tried without a page.

import type { StripeEmbeddedCheckout } from '@stripe/stripe-js'
import { forgetStripeJs, loadStripeJs } from './loadStripeJs'

interface DrawnForm {
  publishableKey: string
  clientSecret: string
  box: HTMLElement
  /** It can be seen. Again, if it was doubted and came after all. */
  onOpen: () => void
  /** It was filled in and Stripe took it. It is gone by then. That proves nothing: ask the server. */
  onDone: () => void
  /** Its frame is there and shows no sign of a form. It is left where it is. */
  onDoubt: () => void
  /** There is no form. `network`: Stripe.js didn't come, which a filter or an ad blocker does too. */
  onBlocked: (why: 'network' | 'form') => void
}

/** Longer than this, nobody waits. */
const WAIT_MS = 20_000
const LOOK_EVERY_MS = 200

// Stripe allows one form on a page. One that is still being made when another is
// asked for has to be made, and taken down, first.
let last: Promise<void> = Promise.resolve()

/** Draws the form. Answers how to take it down, at any time; nothing is said after that. */
export function drawStripeForm({ publishableKey, clientSecret, box, onOpen, onDone, onDoubt, onBlocked }: DrawnForm): () => void {
  let left = false
  let step: 'loading' | 'making' | 'drawn' = 'loading'
  let form: StripeEmbeddedCheckout | null = null
  let looking: ReturnType<typeof setInterval> | undefined

  const before = last
  let next = () => {}
  last = new Promise((done) => { next = done })

  const takeDown = () => {
    left = true
    clearTimeout(waited)
    clearInterval(looking)
    form?.destroy()
    form = null
    // Nothing of it is there for the next one to trip over, unless Stripe is making it right now.
    if (step !== 'making') next()
  }
  const giveUp = (why: 'network' | 'form') => {
    if (left) return
    takeDown()
    next()
    forgetStripeJs()
    onBlocked(why)
  }
  const waited = setTimeout(() => {
    if (step === 'drawn') onDoubt()
    else giveUp(step === 'loading' ? 'network' : 'form')
  }, WAIT_MS)

  /** Stripe tells nobody that its form works. A frame that has one takes the form's height, and one that is blocked, or whose secret is too old, keeps its first. */
  const watch = (frame: HTMLIFrameElement) => {
    const first = frame.offsetHeight
    frame.addEventListener('load', () => { if (!left) onOpen() }, { once: true })
    looking = setInterval(() => {
      if (frame.offsetHeight === first) return
      clearInterval(looking)
      clearTimeout(waited)
      onOpen()
    }, LOOK_EVERY_MS)
  }

  const make = async () => {
    await before
    if (left) return
    const Stripe = await loadStripeJs()
    if (left) return
    step = 'making'
    const made = await Stripe(publishableKey).createEmbeddedCheckoutPage({
      fetchClientSecret: async () => clientSecret,
      onComplete: () => {
        if (left) return
        takeDown()
        onDone()
      },
    })
    step = 'drawn'
    if (left) {
      made.destroy()
      return next()
    }
    form = made
    made.mount(box)
    const frame = box.querySelector('iframe')
    if (frame) watch(frame)
    else onOpen()
  }
  make().catch(() => {
    if (left) next()
    else giveUp(step === 'loading' ? 'network' : 'form')
  })
  return takeDown
}

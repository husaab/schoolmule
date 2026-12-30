// Stripe's own form drawn in a box of our page (embedded Checkout). Stripe.js
// comes from Stripe, as it must, and only when a form is drawn: `/pure` loads
// nothing by itself. The card is typed into Stripe's frame and never reaches
// SchoolMule. Apart from StripeForm.tsx so that it can be tried without a page.

import type { StripeEmbeddedCheckout } from '@stripe/stripe-js'
import { loadStripe } from '@stripe/stripe-js/pure'

interface DrawnForm {
  publishableKey: string
  clientSecret: string
  box: HTMLElement
  /** It can be seen. */
  onOpen: () => void
  /** It was filled in and Stripe took it. It is gone by then. That proves nothing: ask the server. */
  onDone: () => void
  /** Stripe.js or its form couldn't be loaded. */
  onBlocked: () => void
}

// Stripe allows one form on a page. One that is still being made when another is
// asked for has to be made, and taken down, first.
let last: Promise<unknown> = Promise.resolve()

/** Draws the form. Answers how to take it down, at any time; nothing is said after that. */
export function drawStripeForm({ publishableKey, clientSecret, box, onOpen, onDone, onBlocked }: DrawnForm): () => void {
  let left = false
  let form: StripeEmbeddedCheckout | null = null
  const takeDown = () => {
    left = true
    form?.destroy()
    form = null
  }

  const make = async () => {
    if (left) return
    const stripe = await loadStripe(publishableKey)
    if (left || !stripe) return
    const made = await stripe.createEmbeddedCheckoutPage({
      fetchClientSecret: async () => clientSecret,
      onComplete: () => {
        if (left) return
        takeDown()
        onDone()
      },
    })
    if (left) return made.destroy()
    form = made
    made.mount(box)
    const frame = box.querySelector('iframe')
    if (frame) frame.addEventListener('load', () => { if (!left) onOpen() }, { once: true })
    else onOpen()
  }
  last = last.then(make).catch(() => { if (!left) onBlocked() })
  return takeDown
}

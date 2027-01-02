// Stripe.js, from Stripe itself (as it must be), and only when a form is drawn.
// Stripe's own loader (@stripe/stripe-js) waits for as long as the network does
// and hands the same hanging load to the next try, so this page has its own:
// one that can be forgotten. The types are the package's.

import type { StripeConstructor } from '@stripe/stripe-js'

/** The version the package's types are for (a test holds the two together). */
export const STRIPE_JS = 'https://js.stripe.com/endive/stripe.js'

type StripeWindow = { Stripe?: StripeConstructor }
let loading: Promise<StripeConstructor> | null = null
// A browser makes one download of an address and shares it, a hanging one too, so a new start needs a new one. Stripe takes any query here.
let starts = 0

/** Starts clean: the next form gets a new Stripe.js, which knows nothing of the one that didn't work. */
export function forgetStripeJs(): void {
  loading = null
  starts++
  delete (window as unknown as StripeWindow).Stripe
  document.querySelectorAll<HTMLScriptElement>(`script[src^="${STRIPE_JS}"]`).forEach((script) => script.remove())
}

export function loadStripeJs(): Promise<StripeConstructor> {
  const ready = (window as unknown as StripeWindow).Stripe
  if (ready) return Promise.resolve(ready)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = starts === 0 ? STRIPE_JS : `${STRIPE_JS}?start=${starts}`
    const failed = () => {
      forgetStripeJs()
      reject(new Error('Stripe.js did not load'))
    }
    script.onerror = failed
    script.onload = () => {
      const loaded = (window as unknown as StripeWindow).Stripe
      if (loaded) resolve(loaded)
      else failed()
    }
    document.head.append(script)
  })
  return loading
}

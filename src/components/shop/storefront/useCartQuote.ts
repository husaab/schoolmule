'use client'

// The cart priced by the server, kept up to date as the cart changes. Until
// the server answers for the cart as it is now, the page shows an estimate
// from the shop it already has (so a quantity change shows at once and the
// totals follow); `confirmed` says whether what's shown is the server's.
//
// Slice 8: the discount code kept with the cart goes with each quote, and
// the answer says whether it applies. The estimate never takes a code or
// the sibling percent off by itself: while either could change the total,
// `pending` is true and the page shows the totals that depend on it as
// placeholders until the server answers (a staff viewer's staff prices are
// the server's own numbers, so the estimate uses them).

import { useCallback, useEffect, useState } from 'react'
import { quoteShopCart } from '@/services/shopPublicService'
import type { PublicShop, ShopQuote } from '@/services/types/shop'
import { cartSignature, estimateQuote, quoteLineKey, type CartItem } from '@/lib/shopCart'
import { discountsPending, estimateShown, siblingPossible } from '@/lib/shopDiscounts'

const QUIET_MS = 200

export interface CartQuote {
  quote: ShopQuote
  /** The server's answer for the cart (and code) as it is now. */
  confirmed: boolean
  /** Not confirmed, and a code or the sibling percent could change the total: what depends on it waits. */
  pending: boolean
  /** The last answer had something off (keeps the Discounts line's place while waiting). */
  hadDiscount: boolean
  /** The last attempt for this cart failed. */
  error: string | null
  retry: () => void
  /** A fresh quote the server sent with a refusal (CART_CHANGED, OUT_OF_STOCK), for the cart and code it was sent. */
  accept: (quote: ShopQuote, forCart: readonly CartItem[], forCode?: string | null) => void
}

/** What a quote is for: the cart and the code sent with it. */
const signatureOf = (cart: readonly CartItem[], code: string | null | undefined): string => `${cartSignature(cart)}#${code ?? ''}`

export function useCartQuote(slug: string, cart: CartItem[], shop: PublicShop | null, code: string | null = null): CartQuote {
  const sig = signatureOf(cart, code)
  const [server, setServer] = useState<{ sig: string; quote: ShopQuote } | null>(null)
  const [failed, setFailed] = useState<{ sig: string; message: string } | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!shop || cart.length === 0) return
    let live = true
    const timer = setTimeout(() => {
      quoteShopCart(slug, cart, code)
        .then((quote) => {
          if (!live) return
          setServer({ sig, quote })
          setFailed(null)
        })
        .catch((err) => {
          if (live) setFailed({ sig, message: err instanceof Error ? err.message : 'Couldn’t check your cart.' })
        })
    }, QUIET_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // The cart array is the store's own: it changes only when the cart does.
  }, [slug, sig, cart, shop, code, tick])

  const confirmed = Boolean(server && server.sig === sig)
  const last = server?.quote ?? null
  const quote = confirmed && server ? server.quote : estimateShown(estimateQuote(cart, shop, last), last, quoteLineKey)
  const pending = !confirmed && discountsPending({ code, last, sibling: siblingPossible(shop, cart) })
  const hadDiscount = Boolean(code) || Boolean(last && (last.discountCents ?? 0) > 0)
  const retry = useCallback(() => setTick((t) => t + 1), [])
  const accept = useCallback((q: ShopQuote, forCart: readonly CartItem[], forCode: string | null = null) => setServer({ sig: signatureOf(forCart, forCode), quote: q }), [])

  return { quote, confirmed, pending, hadDiscount, error: failed && failed.sig === sig ? failed.message : null, retry, accept }
}

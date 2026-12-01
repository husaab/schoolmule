'use client'

// The cart priced by the server, kept up to date as the cart changes. Until
// the server answers for the cart as it is now, the page shows an estimate
// from the shop it already has (so a quantity change shows at once and the
// totals follow); `confirmed` says whether what's shown is the server's.

import { useCallback, useEffect, useState } from 'react'
import { quoteShopCart } from '@/services/shopPublicService'
import type { PublicShop, ShopQuote } from '@/services/types/shop'
import { cartSignature, estimateQuote, type CartItem } from '@/lib/shopCart'

const QUIET_MS = 200

export interface CartQuote {
  quote: ShopQuote
  /** The server's answer for the cart as it is now. */
  confirmed: boolean
  /** The last attempt for this cart failed. */
  error: string | null
  retry: () => void
  /** A fresh quote the server sent with a refusal (CART_CHANGED, OUT_OF_STOCK), for the cart it was sent. */
  accept: (quote: ShopQuote, forCart: readonly CartItem[]) => void
}

export function useCartQuote(slug: string, cart: CartItem[], shop: PublicShop | null): CartQuote {
  const sig = cartSignature(cart)
  const [server, setServer] = useState<{ sig: string; quote: ShopQuote } | null>(null)
  const [failed, setFailed] = useState<{ sig: string; message: string } | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!shop || cart.length === 0) return
    let live = true
    const timer = setTimeout(() => {
      quoteShopCart(slug, cart)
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
  }, [slug, sig, cart, shop, tick])

  const confirmed = Boolean(server && server.sig === sig)
  const quote = confirmed && server ? server.quote : estimateQuote(cart, shop, server?.quote ?? null)
  const retry = useCallback(() => setTick((t) => t + 1), [])
  const accept = useCallback((q: ShopQuote, forCart: readonly CartItem[]) => setServer({ sig: cartSignature(forCart), quote: q }), [])

  return { quote, confirmed, error: failed && failed.sig === sig ? failed.message : null, retry, accept }
}

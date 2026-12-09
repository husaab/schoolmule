'use client'

// The counter's order priced by the server (POST /shop/orders/quote), kept up
// to date as it changes. Until the server answers for the order as it is
// now, the screen shows an estimate from the products it already has, so a
// tap shows at once and the totals follow; `confirmed` says whether what's
// shown is the server's. The storefront's useCartQuote, for the counter.

import { useCallback, useEffect, useState } from 'react'
import { cartSignature } from '@/lib/shopCart'
import { estimateCounterQuote, type CounterItem, type CounterProduct } from '@/lib/shopCounter'
import { quoteCounterOrder } from '@/services/shopOrdersService'
import type { ShopQuote, TaxMode } from '@/services/types/shop'

const QUIET_MS = 200

export interface CounterQuote {
  quote: ShopQuote
  confirmed: boolean
  error: string | null
  retry: () => void
  /** A fresh quote the server sent with a refusal (CART_CHANGED, OUT_OF_STOCK), for the items it was sent. */
  accept: (quote: ShopQuote, forItems: readonly CounterItem[]) => void
}

export function useCounterQuote(items: CounterItem[], products: readonly CounterProduct[] | null, taxMode: TaxMode): CounterQuote {
  const sig = cartSignature(items)
  const [server, setServer] = useState<{ sig: string; quote: ShopQuote } | null>(null)
  const [failed, setFailed] = useState<{ sig: string; message: string } | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!products || items.length === 0) return
    let live = true
    const timer = setTimeout(() => {
      quoteCounterOrder(items)
        .then((res) => {
          if (!live) return
          setServer({ sig, quote: res.data })
          setFailed(null)
        })
        .catch((err) => {
          if (live) setFailed({ sig, message: err instanceof Error ? err.message : 'Couldn’t check the order.' })
        })
    }, QUIET_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // `items` changes only when the order does (it's the screen's own state).
  }, [sig, items, products, tick])

  const confirmed = items.length > 0 && Boolean(server && server.sig === sig)
  const quote = confirmed && server ? server.quote : estimateCounterQuote(items, products ?? [], taxMode, server?.quote ?? null)
  const retry = useCallback(() => setTick((t) => t + 1), [])
  const accept = useCallback((q: ShopQuote, forItems: readonly CounterItem[]) => setServer({ sig: cartSignature(forItems), quote: q }), [])

  return { quote, confirmed, error: failed && failed.sig === sig ? failed.message : null, retry, accept }
}

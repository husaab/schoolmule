'use client'

// The counter's order priced by the server (POST /shop/orders/quote), kept up
// to date as it changes. Until the server answers for the order as it is
// now, the screen shows an estimate from the products it already has, so a
// tap shows at once and the totals follow; `confirmed` says whether what's
// shown is the server's. The storefront's useCartQuote, for the counter.
//
// Slice 8: the code typed at the counter and the Staff price tick go with
// each quote. With "Staff price" ticked the estimate uses the catalogue's
// staff prices; a code is never taken off before the server says so
// (`pending` holds the totals that depend on it).

import { useCallback, useEffect, useState } from 'react'
import { cartSignature } from '@/lib/shopCart'
import { estimateCounterQuote, type CounterItem, type CounterProduct } from '@/lib/shopCounter'
import { quoteCounterOrder } from '@/services/shopOrdersService'
import type { ShopQuote, TaxMode } from '@/services/types/shop'

const QUIET_MS = 200

export interface CounterQuote {
  quote: ShopQuote
  confirmed: boolean
  /** Not confirmed, with a code to check: the totals wait for the server. */
  pending: boolean
  error: string | null
  retry: () => void
  /** A fresh quote the server sent with a refusal (CART_CHANGED, OUT_OF_STOCK), for the items (and code and tick) it was sent. */
  accept: (quote: ShopQuote, forItems: readonly CounterItem[]) => void
}

export function useCounterQuote(
  items: CounterItem[],
  products: readonly CounterProduct[] | null,
  taxMode: TaxMode,
  options: { code?: string | null; staffPrice?: boolean } = {},
): CounterQuote {
  const code = options.code ?? null
  const staffPrice = options.staffPrice === true
  const extra = `#${code ?? ''}#${staffPrice ? 'staff' : ''}`
  const sig = cartSignature(items) + extra
  const [server, setServer] = useState<{ sig: string; quote: ShopQuote } | null>(null)
  const [failed, setFailed] = useState<{ sig: string; message: string } | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!products || items.length === 0) return
    let live = true
    const timer = setTimeout(() => {
      quoteCounterOrder(items, { code, staffPrice })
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
  }, [sig, items, products, code, staffPrice, tick])

  const confirmed = items.length > 0 && Boolean(server && server.sig === sig)
  const quote = confirmed && server ? server.quote : estimateCounterQuote(items, products ?? [], taxMode, server?.quote ?? null, { staffPrice })
  const pending = !confirmed && items.length > 0 && Boolean(code)
  const retry = useCallback(() => setTick((t) => t + 1), [])
  const accept = useCallback((q: ShopQuote, forItems: readonly CounterItem[]) => setServer({ sig: cartSignature(forItems) + extra, quote: q }), [extra])

  return { quote, confirmed, pending, error: failed && failed.sig === sig ? failed.message : null, retry, accept }
}

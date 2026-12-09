import { ApiError } from './apiClient'
import type { PlaceOrder, PlacedOrder, PublicShop, ShopQuote } from './types/shop'
import { quoteItems, type CartItem } from '@/lib/shopCart'

// The school shop's public pages (/api/shop/public, no sign-in needed).
// A stored token goes with every call, so a signed-in parent is known (their
// children, their name and email); the server treats anyone else as a guest.
//
// Plain fetch rather than apiClient, on purpose: apiClient signs the person
// out and sends them to the front page on any 401, and reports every refusal
// as an error. Here a 401 (SIGN_IN_AGAIN) or a 409 (CART_CHANGED) is part of
// checking out, and the page answers it in place, with the cart kept. Errors
// are still ApiError, with the server's `code` and `data`.

const BASE = `${process.env.NEXT_PUBLIC_BASE_URL}/shop/public`
const slugPath = (schoolSlug: string) => `${BASE}/${encodeURIComponent(schoolSlug)}`

const token = (): string | null => {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem('auth_token')
  } catch {
    return null
  }
}

const OFFLINE = 'Couldn’t reach the shop. Check your connection and try again.'

async function request<T>(url: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<{ data: T; status: number }> {
  const auth = token()
  let response: Response
  try {
    response = await fetch(url, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    })
  } catch {
    throw new ApiError(OFFLINE, { status: 0 })
  }
  let body: { status?: string; message?: string; code?: string | null; data?: unknown } | null = null
  try {
    body = await response.json()
  } catch {
    // A proxy or crash page: keep the status.
  }
  if (!response.ok) {
    throw new ApiError(body?.message || 'Something went wrong. Please try again.', { status: response.status, code: body?.code ?? null, data: body?.data ?? null })
  }
  return { data: (body?.data ?? null) as T, status: response.status }
}

/** The shop as this viewer sees it. 404 "School not found" for an unknown school. */
export const getPublicShop = async (schoolSlug: string): Promise<PublicShop> => (await request<PublicShop>(slugPath(schoolSlug))).data

/**
 * Prices a cart from the catalogue and says what can't be ordered. Each
 * line carries the child it is for when there is one (slice 6), so the same
 * size can be sent twice, for two children. Slice 8: with a discount code,
 * the quote says whether it applies (`code`), in the server's words.
 */
export const quoteShopCart = async (schoolSlug: string, items: readonly CartItem[], code?: string | null): Promise<ShopQuote> =>
  (await request<ShopQuote>(`${slugPath(schoolSlug)}/quote`, { method: 'POST', body: { items: quoteItems(items), ...(code ? { code } : {}) } })).data

/**
 * Places the order. 201 for a new order; 200 with the same answer when the
 * clientKey was used already (a repeated tap or a retry). Refusals:
 * SHOP_CLOSED, CART_CHANGED and OUT_OF_STOCK (with `data.quote`),
 * SIGN_IN_AGAIN, PAYMENTS_UNAVAILABLE, a 403 for a child who isn't theirs,
 * and a 400 with the field's own sentence.
 */
export async function placeShopOrder(schoolSlug: string, body: PlaceOrder): Promise<PlacedOrder> {
  const { data } = await request<PlacedOrder>(`${slugPath(schoolSlug)}/orders`, { method: 'POST', body })
  // The spam check answers 200 with no order; a person never sees it.
  if (!data || typeof data.payPath !== 'string') throw new ApiError('Something went wrong. Please try again.', { status: 200 })
  return data
}

/** The fresh quote a CART_CHANGED or OUT_OF_STOCK refusal carries, or null. */
export function quoteFromError(err: unknown): ShopQuote | null {
  if (!(err instanceof ApiError) || (err.code !== 'CART_CHANGED' && err.code !== 'OUT_OF_STOCK')) return null
  const quote = (err.data as { quote?: unknown } | null)?.quote
  return quote && typeof quote === 'object' && Array.isArray((quote as ShopQuote).lines) ? (quote as ShopQuote) : null
}

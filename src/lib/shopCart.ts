// The School Shop's storefront (slice 2): the cart a family keeps in their
// browser, the fixes a quote offers, checkout's checks, and the words the
// public pages and the order page compute. Pure (apart from the cart store,
// which takes its storage as an argument), so it is tested in node
// (shopCart.test.ts). The server prices every cart again and decides; nothing
// here is trusted by it.

import { formatCents } from './paymentField'
import { linesWithTax } from './paymentTax'
import type {
  PlaceOrder,
  PublicOrder,
  PublicOrderItem,
  PublicProduct,
  PublicShop,
  PublicVariant,
  QuoteLine,
  ShopFulfilment,
  ShopPayMethod,
  ShopQuote,
  TaxMode,
} from '@/services/types/shop'

// ─── The server's limits and words ───────────────────────────────────

/** Different sizes in one order. */
export const CART_MAX_LINES = 20
/** The most of one size any product allows (its maxPerOrder is lower or equal). */
export const CART_MAX_QUANTITY = 99
export const BUYER_NAME_MAX = 120
export const EMAIL_MAX = 254
export const PHONE_MAX = 30
export const STUDENT_NAME_MAX = 120
export const GRADE_MAX = 20
export const NOTE_MAX = 500

export const STUDENT_NAME_PROBLEM = 'Add the student’s name so the school knows who it’s for.'
export const FULFILMENT_PROBLEM = 'Choose how you’d like to get your order.'
export const ORDER_CANCELLED = 'This order was cancelled because it wasn’t paid in time. Nothing was charged.'
export const SHOP_CANT_ORDER = 'The shop can’t take orders right now. Please check back soon.'
export const PREVIEW_NOTICE = 'Preview: your shop is closed. Only staff can see this.'

// ─── The cart ────────────────────────────────────────────────────────

/** One size in the cart. The cart is only ever a list of these. */
export interface CartItem {
  variantId: string
  quantity: number
}

/** The part of localStorage the cart uses (a fake in tests). */
export interface CartStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** One cart per school: 'sm.shopCart:<slug>'. */
export const cartStorageKey = (schoolSlug: string): string => `sm.shopCart:${schoolSlug.trim().toLowerCase()}`

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

const clampQuantity = (n: number, max = CART_MAX_QUANTITY): number => Math.max(0, Math.min(Math.floor(n), max))

/**
 * Whatever was stored, as a clean cart: valid sizes only, whole quantities
 * from 1 to 99, the same size once (quantities added), at most 20 sizes.
 * Anything unreadable is an empty cart.
 */
export function normalizeCart(raw: unknown): CartItem[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: unknown[] }).items : []
  let out: CartItem[] = []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue
    const { variantId, quantity } = entry as { variantId?: unknown; quantity?: unknown }
    if (typeof variantId !== 'string' || !ID_RE.test(variantId)) continue
    const qty = typeof quantity === 'number' && Number.isFinite(quantity) ? clampQuantity(quantity) : 0
    if (qty < 1) continue
    out = addItem(out, variantId, qty)
  }
  return out
}

/** A stored cart (JSON), or an empty one when it can't be read. */
export function parseCart(text: string | null | undefined): CartItem[] {
  if (!text) return []
  try {
    return normalizeCart(JSON.parse(text))
  } catch {
    return []
  }
}

export const quantityOf = (items: readonly CartItem[], variantId: string): number =>
  items.find((i) => i.variantId === variantId)?.quantity ?? 0

/** Every item, counted: "Cart · 3". */
export const cartCount = (items: readonly CartItem[]): number => items.reduce((sum, i) => sum + i.quantity, 0)

/** A new size can't go in: the cart already has 20 different sizes. */
export const cartIsFull = (items: readonly CartItem[], variantId: string): boolean =>
  items.length >= CART_MAX_LINES && !items.some((i) => i.variantId === variantId)

/**
 * Adds to the cart: the same size again adds to its quantity, up to `max`
 * (the size's maxQuantity when known). A new size goes last; with 20 sizes
 * already, the cart is returned as it was.
 */
export function addItem(items: readonly CartItem[], variantId: string, quantity: number, max = CART_MAX_QUANTITY): CartItem[] {
  const add = clampQuantity(quantity)
  if (add < 1) return [...items]
  const limit = Math.max(1, Math.min(max, CART_MAX_QUANTITY))
  const at = items.findIndex((i) => i.variantId === variantId)
  if (at >= 0) {
    return items.map((i, n) => (n === at ? { ...i, quantity: Math.min(i.quantity + add, Math.max(limit, i.quantity)) } : i))
  }
  if (items.length >= CART_MAX_LINES) return [...items]
  return [...items, { variantId, quantity: Math.min(add, limit) }]
}

/** Sets one size's quantity; 0 or less takes it out. */
export function setItemQuantity(items: readonly CartItem[], variantId: string, quantity: number): CartItem[] {
  const qty = clampQuantity(quantity)
  if (qty < 1) return removeItem(items, variantId)
  return items.map((i) => (i.variantId === variantId ? { ...i, quantity: qty } : i))
}

export const removeItem = (items: readonly CartItem[], variantId: string): CartItem[] =>
  items.filter((i) => i.variantId !== variantId)

/** Two carts as one (another tab's, say): the same size adds up. */
export function mergeCarts(base: readonly CartItem[], extra: readonly CartItem[]): CartItem[] {
  return extra.reduce<CartItem[]>((cart, i) => addItem(cart, i.variantId, i.quantity), [...base])
}

/** The same cart always gives the same text: what a quote and an order attempt are for. */
export const cartSignature = (items: readonly CartItem[]): string => items.map((i) => `${i.variantId}:${i.quantity}`).join('|')

// ─── The cart's storage ──────────────────────────────────────────────

/**
 * The browser's localStorage when it works, or null (private browsing, a
 * full disk, storage blocked, or no browser at all).
 */
export function browserStorage(): CartStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const probe = 'sm.shopCart:probe'
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    return window.localStorage
  } catch {
    return null
  }
}

// Where a cart lives when storage refuses it, for as long as the page is open.
const memoryCarts = new Map<string, CartItem[]>()

export interface CartStore {
  /** The cart now; the same array until it changes (for useSyncExternalStore). */
  get(): CartItem[]
  set(items: readonly CartItem[]): void
  clear(): void
  /** Reads storage again (another tab changed it). */
  refresh(): void
  subscribe(listener: () => void): () => void
}

/**
 * One school's cart. It is kept in `storage` when it can be, and in memory
 * when storage is missing or throws, so a family never loses what they
 * picked while the page is open.
 */
export function createCartStore(schoolSlug: string, storage: CartStorage | null): CartStore {
  const key = cartStorageKey(schoolSlug)
  const listeners = new Set<() => void>()
  const read = (): CartItem[] => {
    if (storage) {
      try {
        const text = storage.getItem(key)
        if (text !== null) return parseCart(text)
      } catch {
        // Fall through to the copy in memory.
      }
    }
    return memoryCarts.get(key) ?? []
  }
  let current = read()
  const emit = () => listeners.forEach((l) => l())
  return {
    get: () => current,
    set(items) {
      current = normalizeCart(items)
      memoryCarts.set(key, current)
      if (storage) {
        try {
          if (current.length === 0) storage.removeItem(key)
          else storage.setItem(key, JSON.stringify(current))
        } catch {
          // Kept in memory; storage may work again next time.
        }
      }
      emit()
    },
    clear() {
      this.set([])
    },
    refresh() {
      const next = read()
      if (cartSignature(next) === cartSignature(current)) return
      current = next
      emit()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

// ─── A quote's fixes ─────────────────────────────────────────────────

export type QuoteFix = { kind: 'lower'; quantity: number; label: string } | { kind: 'remove'; label: string }

/** The one-tap fix for a line with a problem: lower it to what's left, or take it out. */
export function quoteFix(line: Pick<QuoteLine, 'problem'>): QuoteFix | null {
  const p = line.problem
  if (!p) return null
  if (p.code === 'LIMITED' && typeof p.availableQuantity === 'number' && p.availableQuantity >= 1) {
    return { kind: 'lower', quantity: p.availableQuantity, label: `Change to ${p.availableQuantity}` }
  }
  return { kind: 'remove', label: 'Remove' }
}

export function applyQuoteFix(items: readonly CartItem[], line: Pick<QuoteLine, 'variantId' | 'problem'>): CartItem[] {
  const fix = quoteFix(line)
  if (!fix) return [...items]
  return fix.kind === 'lower' ? setItemQuantity(items, line.variantId, fix.quantity) : removeItem(items, line.variantId)
}

/** Every fix at once. */
export const applyQuoteFixes = (items: readonly CartItem[], quote: Pick<ShopQuote, 'lines'>): CartItem[] =>
  quote.lines.reduce<CartItem[]>((cart, line) => applyQuoteFix(cart, line), [...items])

export const quoteProblemCount = (quote: Pick<ShopQuote, 'lines'> | null | undefined): number =>
  (quote?.lines ?? []).filter((l) => l.problem).length

/**
 * The cart priced from the shop the page already has, before the server's
 * quote arrives (or after the cart changed and it hasn't answered yet), so
 * quantities and totals follow at once. Sizes the page doesn't know keep the
 * last quote's line. Problems come only from the server.
 */
export function estimateQuote(items: readonly CartItem[], shop: Pick<PublicShop, 'products' | 'taxMode'> | null, last: ShopQuote | null = null): ShopQuote {
  const sizes = new Map<string, { product: PublicProduct; variant: PublicVariant }>()
  for (const product of shop?.products ?? []) for (const variant of product.variants) sizes.set(variant.variantId, { product, variant })
  const lastLines = new Map((last?.lines ?? []).map((l) => [l.variantId, l]))
  const priced: { line: QuoteLine; tax: PublicProduct['tax'] }[] = []
  for (const item of items) {
    const known = sizes.get(item.variantId)
    const before = lastLines.get(item.variantId)
    if (known) {
      const { product, variant } = known
      const unit = variant.priceCents
      const keep = before && before.quantity === item.quantity ? before.problem : null
      priced.push({
        tax: product.tax,
        line: {
          variantId: item.variantId,
          productId: product.productId,
          name: product.name,
          sizeLabel: product.hasSizes ? variant.label : null,
          thumbUrl: product.images[0]?.thumbUrl ?? null,
          unitPriceCents: unit,
          quantity: item.quantity,
          amountCents: unit * item.quantity,
          maxQuantity: variant.maxQuantity,
          problem: keep,
        },
      })
    } else if (before) {
      priced.push({ tax: null, line: { ...before, quantity: item.quantity, amountCents: before.unitPriceCents * item.quantity } })
    }
  }
  const counted = priced.filter((p) => !p.line.problem)
  const taxed = linesWithTax(counted.map((p) => ({ amountCents: p.line.amountCents, tax: p.tax })), shop?.taxMode ?? 'added')
  const taxCents = taxed.taxes.reduce((sum, t) => sum + t.cents, 0)
  return {
    lines: priced.map((p) => p.line),
    subtotalCents: taxed.subtotalCents,
    taxCents,
    taxSummary: taxed.taxes,
    totalCents: taxed.totalCents,
    // A size the page can't price yet waits for the server.
    canOrder: priced.length > 0 && priced.length === items.length && counted.length === priced.length,
  }
}

// ─── Words on the shop and product pages ─────────────────────────────

/** "1 item", "3 items". */
export const itemsLabel = (n: number): string => `${n} ${n === 1 ? 'item' : 'items'}`

/** A product card's price: "$24.00", or "From $38.00" when sizes cost different amounts. */
export function fromPriceLabel(range: { minCents: number; maxCents: number } | null | undefined): string {
  if (!range) return ''
  return range.minCents === range.maxCents ? formatCents(range.minCents) : `From ${formatCents(range.minCents)}`
}

/** "plus HST" when tax goes on top, "HST included" when it's in the price, or null for none. */
export function taxNoteLabel(tax: { name: string } | null | undefined, mode: TaxMode): string | null {
  if (!tax) return null
  return mode === 'included' ? `${tax.name} included` : `plus ${tax.name}`
}

/** "Only 2 left", "Sold out", or null for a size in stock. Never a number above 3. */
export function stockNote(v: Pick<PublicVariant, 'stock' | 'left'>): string | null {
  if (v.stock === 'out') return 'Sold out'
  if (v.stock === 'low') return v.left && v.left >= 1 && v.left <= 3 ? `Only ${v.left} left` : 'Only a few left'
  return null
}

/** Under a product's name on its card: "Youth XS to Adult L", "One size", or the office's note. */
export function cardSubtitle(p: Pick<PublicProduct, 'hasSizes' | 'variants' | 'availabilityNote'>): string {
  if (p.availabilityNote) return p.availabilityNote
  if (!p.hasSizes || p.variants.length === 0) return 'One size'
  const first = p.variants[0].label
  const last = p.variants[p.variants.length - 1].label
  return first === last ? first : `${first} to ${last}`
}

const LONG_DAY = { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' } as const
const SHORT_DAY = { timeZone: 'UTC', month: 'short', day: 'numeric' } as const
const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`)

/** 'YYYY-MM-DD' as "Saturday, December 5", never shifted by time zone. */
export const longDay = (iso: string): string => dayOf(iso).toLocaleDateString('en-CA', LONG_DAY)

/** "Order by Saturday, December 5". */
export const orderByLabel = (orderBy: string): string => `Order by ${longDay(orderBy)}`

export type BadgeTone = 'warn' | 'muted' | 'info'

/**
 * The one thing a product's card says before anyone opens it: "Ordering
 * closed", "Sold out", "Sign in to order", "Only 2 left", "Order by Dec 5",
 * in that order of importance; null when there's nothing to say.
 */
export function productBadge(p: Pick<PublicProduct, 'blocked' | 'hasSizes' | 'variants' | 'orderBy'>): { label: string; tone: BadgeTone } | null {
  if (p.blocked === 'closed') return { label: 'Ordering closed', tone: 'muted' }
  if (p.blocked === 'sold_out') return { label: 'Sold out', tone: 'muted' }
  if (p.blocked === 'sign_in') return { label: 'Sign in to order', tone: 'info' }
  const low = p.variants.filter((v) => v.stock === 'low')
  if (low.length > 0) {
    const available = p.variants.filter((v) => v.stock !== 'out')
    if (!p.hasSizes || (low.length === 1 && available.length === 1)) return { label: stockNote(low[0]) ?? 'Only a few left', tone: 'warn' }
    if (low.length === 1) return { label: `${stockNote(low[0])} in ${low[0].label}`, tone: 'warn' }
    return { label: 'Some sizes almost gone', tone: 'warn' }
  }
  if (p.orderBy) return { label: `Order by ${dayOf(p.orderBy).toLocaleDateString('en-CA', SHORT_DAY)}`, tone: 'warn' }
  return null
}

/** The size to start with: the only one that can be ordered, else none (the family picks). */
export function startingVariant(p: Pick<PublicProduct, 'hasSizes' | 'variants'>): PublicVariant | null {
  const open = p.variants.filter((v) => v.stock !== 'out')
  if (!p.hasSizes) return p.variants[0] ?? null
  return open.length === 1 ? open[0] : null
}

/** How many more of this size can go in the cart. */
export const roomFor = (v: Pick<PublicVariant, 'variantId' | 'maxQuantity'>, items: readonly CartItem[]): number =>
  Math.max(0, v.maxQuantity - quantityOf(items, v.variantId))

/** "Polo shirt, navy · Youth M": a cart or order line's name with its size. */
export const lineTitle = (name: string, sizeLabel: string | null | undefined): string => (sizeLabel ? `${name} · ${sizeLabel}` : name)

/** Where "Sign in" goes and comes back from. */
export const signInHref = (returnPath: string): string => `/login?next=${encodeURIComponent(returnPath)}`

/** "/maple-grove/shop", "/maple-grove/shop/<id>", "/maple-grove/shop/cart". */
export const shopHref = (schoolSlug: string, rest = ''): string =>
  `/${encodeURIComponent(schoolSlug)}/shop${rest ? `/${rest.replace(/^\/+/, '')}` : ''}`

export const productHref = (schoolSlug: string, productId: string): string => shopHref(schoolSlug, encodeURIComponent(productId))

// ─── Checkout ────────────────────────────────────────────────────────

export interface CheckoutDraft {
  name: string
  email: string
  phone: string
  /** A guest's student, once for the whole order. */
  studentName: string
  studentGrade: string
  note: string
  fulfilment: ShopFulfilment | ''
  method: ShopPayMethod | ''
  /** A signed-in parent's choice per size: a child's id, null for "someone else", undefined for not chosen yet. */
  childFor: Record<string, string | null | undefined>
}

export type CheckoutField = 'name' | 'email' | 'phone' | 'studentName' | 'studentGrade' | 'note' | 'fulfilment' | 'method' | `child:${string}`

/** What the shop offers, in the order checkout lists it. */
export function fulfilmentChoices(shop: Pick<PublicShop, 'fulfilment'>): ShopFulfilment[] {
  return [...(shop.fulfilment.pickup ? ['pickup' as const] : []), ...(shop.fulfilment.sendHome ? ['send_home' as const] : [])]
}

export function payChoices(shop: Pick<PublicShop, 'paying'>): ShopPayMethod[] {
  return [...(shop.paying.card ? ['card' as const] : []), ...(shop.paying.office ? ['office' as const] : [])]
}

/** A fresh checkout: a signed-in parent's name and email filled in, and the only choice already made. */
export function newCheckoutDraft(shop: Pick<PublicShop, 'viewer' | 'fulfilment' | 'paying'>, items: readonly CartItem[] = []): CheckoutDraft {
  const ways = fulfilmentChoices(shop)
  const pays = payChoices(shop)
  const kids = shop.viewer.signedIn ? shop.viewer.children : []
  const childFor: Record<string, string | null | undefined> = {}
  if (kids.length === 1) for (const i of items) childFor[i.variantId] = kids[0].studentId
  return {
    name: shop.viewer.signedIn ? shop.viewer.name ?? '' : '',
    email: shop.viewer.signedIn ? shop.viewer.email ?? '' : '',
    phone: '',
    studentName: '',
    studentGrade: '',
    note: '',
    fulfilment: ways.length === 1 ? ways[0] : '',
    method: pays[0] ?? '',
    childFor,
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * What to fix before the order can be placed, beside each field. Mirrors the
 * server's checks; it decides. `childLines` are the sizes a signed-in parent
 * with two or more children must say who each is for.
 */
export function checkoutProblems(d: CheckoutDraft, { guest, childLines = [] }: { guest: boolean; childLines?: readonly string[] }): Partial<Record<CheckoutField, string>> {
  const p: Partial<Record<CheckoutField, string>> = {}
  const name = d.name.trim()
  if (!name) p.name = 'Add your name.'
  else if (name.length > BUYER_NAME_MAX) p.name = `Keep your name to ${BUYER_NAME_MAX} characters.`
  const email = d.email.trim()
  if (!email) p.email = 'Add your email. Your receipt goes there.'
  else if (email.length > EMAIL_MAX || !EMAIL_RE.test(email)) p.email = 'That doesn’t look like an email address.'
  if (d.phone.trim().length > PHONE_MAX) p.phone = `Keep the phone number to ${PHONE_MAX} characters.`
  if (guest) {
    const student = d.studentName.trim()
    if (!student) p.studentName = STUDENT_NAME_PROBLEM
    else if (student.length > STUDENT_NAME_MAX) p.studentName = `Keep the name to ${STUDENT_NAME_MAX} characters.`
    if (d.studentGrade.trim().length > GRADE_MAX) p.studentGrade = `Keep the grade to ${GRADE_MAX} characters.`
  } else {
    for (const variantId of childLines) if (d.childFor[variantId] === undefined) p[`child:${variantId}`] = 'Choose who this is for.'
  }
  if (d.note.trim().length > NOTE_MAX) p.note = `Keep the note to ${NOTE_MAX} characters.`
  if (!d.fulfilment) p.fulfilment = FULFILMENT_PROBLEM
  if (!d.method) p.method = 'Choose how you’d like to pay.'
  return p
}

const orNull = (text: string): string | null => text.trim() || null

/** The order to send. Check checkoutProblems first. */
export function placeOrderBody(
  d: CheckoutDraft,
  items: readonly CartItem[],
  { clientKey, guest, expectedTotalCents, ui }: { clientKey: string; guest: boolean; expectedTotalCents: number; ui?: 'embedded' | 'hosted' },
): PlaceOrder {
  const body: PlaceOrder = {
    clientKey,
    items: items.map((i) => ({
      variantId: i.variantId,
      quantity: i.quantity,
      ...(!guest && typeof d.childFor[i.variantId] === 'string' ? { studentId: d.childFor[i.variantId] as string } : {}),
    })),
    buyer: { name: d.name.trim(), email: d.email.trim().toLowerCase(), phone: orNull(d.phone) },
    fulfilment: d.fulfilment as ShopFulfilment,
    method: d.method as ShopPayMethod,
    note: orNull(d.note),
    expectedTotalCents,
    website: '',
  }
  if (guest) body.student = { name: d.studentName.trim(), grade: orNull(d.studentGrade) }
  if (body.method === 'card') body.ui = ui ?? 'hosted'
  return body
}

/** Where a refused order's message belongs (a 400's own sentence), or null to show it above Place order. */
export function checkoutErrorPlace(message: string): CheckoutField | null {
  const m = message.toLowerCase()
  if (m === FULFILMENT_PROBLEM.toLowerCase() || /how you.d like to get|pickup|sent home/.test(m)) return 'fulfilment'
  if (/how you.d like to pay|way of paying/.test(m)) return 'method'
  if (/student/.test(m)) return 'studentName'
  if (/\bgrade\b/.test(m)) return 'studentGrade'
  if (/e-?mail/.test(m)) return 'email'
  if (/phone/.test(m)) return 'phone'
  if (/\bnote\b/.test(m)) return 'note'
  if (/\bname\b/.test(m)) return 'name'
  return null
}

/** "The office holds your order for 7 days." */
export const holdNote = (days: number): string => `The office holds your order for ${days} ${days === 1 ? 'day' : 'days'}.`

/** "Place order and pay $86.00" by card; "Place order" to pay at the office. */
export const placeOrderLabel = (method: ShopPayMethod | '', totalCents: number): string =>
  method === 'card' && totalCents > 0 ? `Place order and pay ${formatCents(totalCents)}` : 'Place order'

/** A one-time key for one attempt at an order (a UUID). */
export function newClientKey(random: () => number = Math.random): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c?.randomUUID && random === Math.random) return c.randomUUID()
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16))
  hex[12] = '4'
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  const h = hex.join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// ─── The family's order page (/pay/<token>) ──────────────────────────

/**
 * Received → Ready → Picked up (or Sent home): each step done or still to
 * come, and the one the order is at now. An order not yet paid by card, or
 * cancelled, has reached none.
 */
export function orderSteps(order: Pick<PublicOrder, 'status' | 'fulfilment'>): { label: string; done: boolean; current: boolean }[] {
  const last = order.fulfilment === 'send_home' ? 'Sent home' : 'Picked up'
  const reached = order.status === 'handed_over' ? 2 : order.status === 'ready' ? 1 : order.status === 'new' ? 0 : -1
  return ['Received', 'Ready', last].map((label, i) => ({ label, done: i <= reached, current: i === reached }))
}

export type OrderTone = 'good' | 'info' | 'warn' | 'muted'

/** The chip beside "Order #1001". `paid`: the charge is paid or settled. */
export function orderChip(order: Pick<PublicOrder, 'status' | 'method'>, paid: boolean): { label: string; tone: OrderTone } {
  if (order.status === 'cancelled') return { label: 'Cancelled', tone: 'muted' }
  if (paid) return { label: 'Paid', tone: 'good' }
  if (order.status === 'awaiting_payment') return { label: 'Waiting for payment', tone: 'warn' }
  return { label: 'To pay at the office', tone: 'info' }
}

/** A time as "3:45 p.m." (in the viewer's own time zone unless one is given). */
export const clockTime = (iso: string, timeZone?: string): string =>
  new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })

/** "Your items are held until 3:45 p.m." (one full stop, though the time ends in one). */
export function heldUntilLabel(payBy: string, timeZone?: string): string {
  const time = clockTime(payBy, timeZone)
  return `Your items are held until ${time}${time.endsWith('.') ? '' : '.'}`
}

/** "Pay $61.02 at the office by Tuesday, December 8." (the school's day). */
export function payAtOfficeLabel(cents: number, holdUntil: string | null | undefined): string {
  if (!holdUntil) return `Pay ${formatCents(cents)} at the office.`
  const day = new Date(holdUntil).toLocaleDateString('en-CA', { timeZone: 'America/Toronto', weekday: 'long', month: 'long', day: 'numeric' })
  return `Pay ${formatCents(cents)} at the office by ${day}.`
}

/** How the family gets the order, in one line. */
export function getItLabel(order: Pick<PublicOrder, 'fulfilment' | 'studentName'>): string {
  if (order.fulfilment === 'pickup') return 'Pick it up at the office.'
  return order.studentName ? `It will be sent home with ${order.studentName}.` : 'It will be sent home with your child.'
}

/** The same line once it's all been handed over: "Picked up on Nov 27." (slice 3). */
export function gotItLabel(order: Pick<PublicOrder, 'fulfilment' | 'studentName' | 'status' | 'handedOverAt'>): string {
  if (order.status !== 'handed_over') return getItLabel(order)
  const day = order.handedOverAt
    ? ` on ${new Date(order.handedOverAt).toLocaleDateString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric' })}`
    : ''
  return order.fulfilment === 'send_home' ? `Sent home${day}.` : `Picked up${day}.`
}

/** Under an order line's name: "Youth M · for Noor". */
export const orderItemDetail = (item: { sizeLabel: string | null; studentName: string | null }): string =>
  [item.sizeLabel, item.studentName ? `for ${item.studentName}` : null].filter(Boolean).join(' · ')

// ─── The family's order page, once the office has it (slice 3) ───────

/** The cancelled order's sentences, by why it was cancelled. */
export const ORDER_CANCELLED_SENTENCES = {
  unpaid: ORDER_CANCELLED,
  office: 'The school cancelled this order.',
  hold_expired: 'This order was cancelled because it wasn’t paid for at the office in time.',
  refunded: 'This order was refunded and cancelled.',
} as const

/** What a cancelled order's page says, and whether to add that nothing was charged. */
export function cancelledSentence(order: Pick<PublicOrder, 'cancelReason'>): { text: string; nothingCharged: boolean } {
  const reason = order.cancelReason ?? 'unpaid'
  const text = ORDER_CANCELLED_SENTENCES[reason] ?? ORDER_CANCELLED
  // The unpaid sentence says it already; a refund was a charge, given back.
  return { text, nothingCharged: reason === 'office' || reason === 'hold_expired' }
}

const shortDay = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric' })

/** The day each step was reached ("Nov 27"), or null: received, ready, then handed over. */
export function orderStepDays(order: Pick<PublicOrder, 'status' | 'placedAt' | 'readyAt' | 'handedOverAt'>): (string | null)[] {
  const steps = orderSteps({ status: order.status, fulfilment: 'pickup' })
  const at = [order.placedAt, order.readyAt ?? null, order.handedOverAt ?? null]
  return at.map((iso, i) => (iso && steps[i].done ? shortDay(iso) : null))
}

/**
 * How much of a line has been handed over: "2 of 3 handed over", "Handed
 * over Nov 28" (the day the whole order was, when it was), "Handed over", or
 * null while none of it is.
 */
export function itemHandedOverLabel(item: Pick<PublicOrderItem, 'quantity' | 'handedOver'>, order: Pick<PublicOrder, 'handedOverAt'>): string | null {
  const done = item.handedOver ?? 0
  if (done <= 0) return null
  if (done < item.quantity) return `${done} of ${item.quantity} handed over`
  return order.handedOverAt ? `Handed over ${shortDay(order.handedOverAt)}` : 'Handed over'
}

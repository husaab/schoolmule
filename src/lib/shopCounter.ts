// Selling at the counter (slice 5): what the office can pick on New order and
// what each size says, the order being built and its estimated totals until
// the counter quote answers, who it's for and who's buying, how it's handed
// over and paid, the checks before Place order, the body sent, and the words
// after. Pure, so the web and the app share it (shopCounter.test.ts). The
// server prices the order again by the counter's rules and decides.
//
// The counter ignores whether the shop is open, "families only", order-by
// dates and a product's most-per-order. Stock still counts. From slice 6 it
// also ignores grades and limits, but shows them ("For Grades 1 to 3 · 1 per
// student") so the office can say no; a product with two or more options is
// chosen by its options (shopOptions.ts). From slice 7 a bundle is sold here
// too, its items chosen one by one (its stock is its items' stock).

import { formatCents, parseDollars } from './paymentField'
import { linesWithTax } from './paymentTax'
import { LOW_STOCK_MAX, normalizeOptions, priceRangeLabel } from './shop'
import { shownLimitLine } from './shopLimits'
import { estimateParts, isBundle } from './shopBundles'
import { STAFF_PRICE_LABEL, discountTotalsOf } from './shopDiscounts'
import {
  BUYER_NAME_MAX,
  CART_MAX_LINES,
  CART_MAX_QUANTITY,
  EMAIL_MAX,
  PHONE_MAX,
  addItem,
  cartIsFull,
  itemKey,
  quoteLineKey,
  removeItem,
  setItemQuantity,
  setLineQuantity,
  type CartItem,
} from './shopCart'
import { OFFICE_NOTE_MAX, PAYMENTS_UNAVAILABLE, PAYMENT_NOTE_MAX } from './shopOrders'
import type {
  BundleChoice,
  CounterGuardian,
  CounterHandover,
  CounterOrder,
  CounterPayment,
  CounterStudent,
  OfficePaymentKind,
  ProductOption,
  QuoteLine,
  ShopOrderDetail,
  ShopProduct,
  ShopQuote,
  TaxMode,
} from '@/services/types/shop'

export type { CartItem as CounterItem }

// ─── What can be sold here ───────────────────────────────────────────

export interface CounterSize {
  variantId: string
  /** 'One size' for a product without sizes; "Youth M / Navy" for a combination. */
  label: string
  /** Aligned with the product's options ([] without options). */
  optionValues: string[]
  priceCents: number
  /** Null: not counted (always available). */
  stockQty: number | null
  /** Slice 8: what a staff member pays with "Staff price" ticked (its own, else the product's), when lower. Optional so a list made before still reads. */
  staffPriceCents?: number | null
}

/** A size's staff price, when it has one lower than its price. */
export const counterStaffPrice = (size: Pick<CounterSize, 'priceCents' | 'staffPriceCents'>): number | null =>
  typeof size.staffPriceCents === 'number' && size.staffPriceCents < size.priceCents ? size.staffPriceCents : null

export interface CounterProduct {
  productId: string
  name: string
  categoryName: string | null
  /** A draft with a price can be sold at the counter; it says so. */
  draft: boolean
  hasSizes: boolean
  thumbUrl: string | null
  tax: { name: string; rateMilli: number } | null
  /** Its sizes that aren't hidden and have a price, in order. */
  sizes: CounterSize[]
  /** "$24.00", or "$24.00 to $27.00". */
  priceLabel: string
  /** Its options, with only the values some size here has ([] without options). */
  options: ProductOption[]
  /** "For Grades 1 to 3 · 1 per student": not enforced here, shown so the office can say no. */
  limitLine: string | null
  /** Slice 7: a bundle is chosen item by item. Optional so a list made before it still reads. */
  kind?: 'product' | 'bundle'
  /** A bundle's items, each with what can be chosen; [] for a product. */
  items?: CounterBundleItem[]
  savingCents?: number | null
}

/** One combination of a bundle's item at the counter (any price: inside a bundle only the bundle's counts). */
export interface CounterItemSize {
  variantId: string
  label: string
  optionValues: string[]
  /** Null: not counted. */
  stockQty: number | null
}

/** One item of a bundle at the counter. */
export interface CounterBundleItem {
  itemId: string
  productId: string
  name: string
  thumbUrl: string | null
  quantity: number
  /** With only the values some size has ([] when there is nothing to choose). */
  options: ProductOption[]
  /** Its combinations that aren't hidden, in order. */
  sizes: CounterItemSize[]
}

/** A bundle's items as the counter chooses them, from the school's products (an item whose product isn't there has nothing to choose). */
function counterBundleItems(bundle: ShopProduct, products: readonly ShopProduct[]): CounterBundleItem[] {
  return (bundle.items ?? []).map((item) => {
    const p = products.find((x) => x.productId === item.productId)
    const normal = p ? normalizeOptions(p) : { options: [], variants: [] }
    const sizes = [...normal.variants]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((v) => !v.hidden)
      .map((v) => ({ variantId: v.variantId, label: v.label, optionValues: v.optionValues, stockQty: v.stockQty }))
    // Hidden combinations can't be chosen; with one left there is nothing to choose.
    const options = sizes.length <= 1 ? [] : normal.options
      .map((o, i) => ({ name: o.name, values: o.values.filter((value) => sizes.some((s) => s.optionValues[i] === value)) }))
      .filter((o) => o.values.length > 0)
    return { itemId: item.itemId, productId: item.productId, name: item.name, thumbUrl: item.thumbUrl ?? p?.images[0]?.thumbUrl ?? null, quantity: item.quantity, options, sizes }
  })
}

/** A variant's staff price as the office's catalogue sends it (its own, else the product's); nothing when it has none, so a size reads as before. */
const staffOfVariant = (v: { effectiveStaffPriceCents?: number | null; staffPriceCents?: number | null }, p: Pick<ShopProduct, 'staffPriceCents'>): Pick<CounterSize, 'staffPriceCents'> => {
  const own = typeof v.effectiveStaffPriceCents === 'number' ? v.effectiveStaffPriceCents : typeof v.staffPriceCents === 'number' ? v.staffPriceCents : p.staffPriceCents
  return typeof own === 'number' ? { staffPriceCents: own } : {}
}

/**
 * The products the counter can sell: on sale, or a draft with a price (never
 * archived), with the sizes that aren't hidden and have a price. On sale
 * first, then drafts, each in the office's order. A bundle comes with its
 * items (slice 7).
 */
export function counterProducts(products: readonly ShopProduct[]): CounterProduct[] {
  const list: CounterProduct[] = []
  for (const p of products) {
    if (p.status === 'archived') continue
    if (isBundle(p)) {
      const own = p.variants.filter((v) => !v.hidden).map((v) => ({ ...v, price: typeof v.effectivePriceCents === 'number' ? v.effectivePriceCents : p.priceCents }))
      const priced = own.find((v) => typeof v.price === 'number')
      if (!priced || (p.items ?? []).length === 0) continue
      list.push({
        productId: p.productId,
        name: p.name,
        categoryName: p.categoryName,
        draft: p.status === 'draft',
        hasSizes: false,
        thumbUrl: p.images[0]?.thumbUrl ?? p.items?.find((i) => i.thumbUrl)?.thumbUrl ?? null,
        tax: p.tax ? { name: p.tax.name, rateMilli: p.tax.rateMilli } : null,
        // Its one variant: no stock of its own.
        sizes: [{ variantId: priced.variantId, label: priced.label, optionValues: [], priceCents: priced.price as number, stockQty: null, ...staffOfVariant(priced, p) }],
        priceLabel: priceRangeLabel({ minCents: priced.price as number, maxCents: priced.price as number }),
        options: [],
        limitLine: shownLimitLine(p),
        kind: 'bundle',
        items: counterBundleItems(p, products),
        savingCents: p.savingCents ?? null,
      })
      continue
    }
    const normal = normalizeOptions(p)
    const sizes = [...normal.variants]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((v) => !v.hidden && typeof v.effectivePriceCents === 'number')
      .map((v) => ({ variantId: v.variantId, label: v.label, optionValues: v.optionValues, priceCents: v.effectivePriceCents as number, stockQty: v.stockQty, ...staffOfVariant(v, p) }))
    if (sizes.length === 0) continue
    const options = normal.options.map((o, i) => ({ name: o.name, values: o.values.filter((value) => sizes.some((s) => s.optionValues[i] === value)) }))
    const prices = sizes.map((s) => s.priceCents)
    list.push({
      productId: p.productId,
      name: p.name,
      categoryName: p.categoryName,
      draft: p.status === 'draft',
      hasSizes: p.hasSizes,
      thumbUrl: p.images[0]?.thumbUrl ?? null,
      tax: p.tax ? { name: p.tax.name, rateMilli: p.tax.rateMilli } : null,
      sizes,
      priceLabel: priceRangeLabel({ minCents: Math.min(...prices), maxCents: Math.max(...prices) }),
      options,
      limitLine: shownLimitLine(p),
    })
  }
  return [...list.filter((p) => !p.draft), ...list.filter((p) => p.draft)]
}

/** The picker's search: every word in the name, the category, a size, or (a bundle) an item's name. */
export function counterProductMatches(p: Pick<CounterProduct, 'name' | 'categoryName' | 'sizes' | 'items'>, q: string): boolean {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = [p.name, p.categoryName ?? '', ...p.sizes.map((s) => s.label), ...(p.items ?? []).map((i) => i.name)].join(' ').toLowerCase()
  return words.every((w) => text.includes(w))
}

// ─── Bundles at the counter (slice 7) ────────────────────────────────

/**
 * How many of each combination the order takes already: an item's own
 * lines, and each bundle line's items as chosen (its count times the
 * bundles). The counter checks a bundle's items against what's left.
 */
export function piecesInOrder(items: readonly CartItem[], products: readonly CounterProduct[]): Map<string, number> {
  const bundles = new Map<string, CounterProduct>()
  for (const p of products) if (p.kind === 'bundle') for (const s of p.sizes) bundles.set(s.variantId, p)
  const used = new Map<string, number>()
  const add = (variantId: string, n: number) => used.set(variantId, (used.get(variantId) ?? 0) + n)
  for (const line of items) {
    const bundle = bundles.get(line.variantId)
    if (!bundle) {
      add(line.variantId, line.quantity)
      continue
    }
    for (const c of line.choices ?? []) {
      const item = bundle.items?.find((i) => i.itemId === c.itemId)
      if (item) add(c.variantId, item.quantity * line.quantity)
    }
  }
  return used
}

/** An item's combination at the counter: whether one more bundle can take it, and its stock (the office sees the real count). */
export function itemSizeState(size: Pick<CounterItemSize, 'stockQty' | 'variantId'>, item: Pick<CounterBundleItem, 'quantity'>, used: ReadonlyMap<string, number>, lowAt: number = LOW_STOCK_MAX): SizeButtonState {
  if (size.stockQty == null) return { canAdd: true, note: null, tone: null }
  const left = size.stockQty - (used.get(size.variantId) ?? 0)
  if (size.stockQty <= 0 || size.stockQty < item.quantity) return { canAdd: false, note: 'Sold out', tone: 'out' }
  if (left < item.quantity) return { canAdd: false, note: 'All in the order', tone: 'low' }
  return { canAdd: true, note: `${size.stockQty} left`, tone: size.stockQty <= lowAt ? 'low' : null }
}

/** Each item's combination as chosen at the counter (the only one for an item without options), or null for one still to choose. */
export function counterItemSize(item: CounterBundleItem, choices: readonly (string | null)[] | undefined): CounterItemSize | null {
  if (item.options.length === 0) return item.sizes.length === 1 ? item.sizes[0] : null
  if (!choices || choices.length === 0 || choices.some((c) => c === null)) return null
  return item.sizes.find((s) => item.options.every((_, i) => s.optionValues[i] === choices[i])) ?? null
}

/** The choices sent for a bundle once every item is chosen; null until then. */
export function counterBundleChoices(bundle: Pick<CounterProduct, 'items'>, picks: Readonly<Record<string, (string | null)[]>>): BundleChoice[] | null {
  const out: BundleChoice[] = []
  for (const item of bundle.items ?? []) {
    const size = counterItemSize(item, picks[item.itemId])
    if (!size) return null
    out.push({ itemId: item.itemId, variantId: size.variantId })
  }
  return out
}

/** How many more of this bundle, with these choices, the order can take: each counted item's stock left, never over 99 in all. */
export function bundleRoomAtCounter(bundle: CounterProduct, choices: readonly BundleChoice[], items: readonly CartItem[], products: readonly CounterProduct[]): number {
  const used = piecesInOrder(items, products)
  const own = bundle.sizes[0]
  const inOrder = own ? quantityIn(items, own.variantId) : 0
  let room = CART_MAX_QUANTITY - inOrder
  for (const c of choices) {
    const item = bundle.items?.find((i) => i.itemId === c.itemId)
    const size = item?.sizes.find((s) => s.variantId === c.variantId)
    if (!item || !size) return 0
    if (size.stockQty == null) continue
    room = Math.min(room, Math.floor((size.stockQty - (used.get(size.variantId) ?? 0)) / Math.max(1, item.quantity)))
  }
  return Math.max(0, room)
}

/** One more of a bundle with these choices (when its items' stock allows); the same items otherwise. */
export function addBundle(items: readonly CartItem[], bundle: CounterProduct, choices: readonly BundleChoice[], products: readonly CounterProduct[]): CartItem[] {
  const own = bundle.sizes[0]
  if (!own || bundleRoomAtCounter(bundle, choices, items, products) < 1) return [...items]
  return addItem(items, own.variantId, 1, CART_MAX_QUANTITY, undefined, choices)
}

/** The most a bundle's line in the order can go to: what it has, and what its items' stock still allows. */
export function bundleLineMax(line: CartItem, bundle: CounterProduct, items: readonly CartItem[], products: readonly CounterProduct[]): number {
  return line.quantity + bundleRoomAtCounter(bundle, line.choices ?? [], items, products)
}

/** The most of one size the order can take: what's in stock when counted, never over 99. */
export const sizeMax = (size: Pick<CounterSize, 'stockQty'>): number =>
  size.stockQty == null ? CART_MAX_QUANTITY : Math.max(0, Math.min(size.stockQty, CART_MAX_QUANTITY))

export interface SizeButtonState {
  /** Another one can go in the order. */
  canAdd: boolean
  /** "5 left", "Sold out", "All in the order", or null when not counted. */
  note: string | null
  tone: 'out' | 'low' | null
}

/** Whether the counter can add one more of a size: in stock, and not all of it in the order already. */
export const counterCanAdd = (size: Pick<CounterSize, 'stockQty'>, inOrder: number): boolean => sizeButtonState(size, inOrder).canAdd

/** A size button on the picker: whether a tap adds one, and the stock beside it (the office sees the real count). */
export function sizeButtonState(size: Pick<CounterSize, 'stockQty'>, inOrder: number, lowAt: number = LOW_STOCK_MAX): SizeButtonState {
  const max = sizeMax(size)
  if (size.stockQty != null && size.stockQty <= 0) return { canAdd: false, note: 'Sold out', tone: 'out' }
  if (inOrder >= max) return { canAdd: false, note: size.stockQty == null ? null : 'All in the order', tone: size.stockQty == null ? null : 'low' }
  if (size.stockQty == null) return { canAdd: true, note: null, tone: null }
  return { canAdd: true, note: `${size.stockQty} left`, tone: size.stockQty <= lowAt ? 'low' : null }
}

// ─── The order being built ───────────────────────────────────────────

export const ORDER_FULL = `An order can have up to ${CART_MAX_LINES} different items.`

export const quantityIn = (items: readonly CartItem[], variantId: string): number =>
  items.reduce((sum, i) => (i.variantId === variantId ? sum + i.quantity : sum), 0)

/** One more of a size (to its stock); the same items when it can't take another. */
export const addOne = (items: readonly CartItem[], size: Pick<CounterSize, 'variantId' | 'stockQty'>): CartItem[] =>
  sizeMax(size) <= quantityIn(items, size.variantId) ? [...items] : addItem(items, size.variantId, 1, sizeMax(size))

/** A line's quantity from its stepper (0 takes it out; never past its stock). */
export const setQuantity = (items: readonly CartItem[], size: Pick<CounterSize, 'variantId' | 'stockQty'>, quantity: number): CartItem[] =>
  setItemQuantity(items, size.variantId, Math.min(quantity, sizeMax(size)))

export { cartIsFull as orderIsFull, removeItem as removeLine }

/** One line's quantity by its key (a bundle's line carries its choices): 0 takes it out, never past `max`. */
export const setLineQuantityAt = (items: readonly CartItem[], key: string, quantity: number, max: number): CartItem[] =>
  setLineQuantity(items, key, Math.min(quantity, max))

/** Each size the page knows, by variantId, with its product. */
export function sizeIndex(products: readonly CounterProduct[]): Map<string, { product: CounterProduct; size: CounterSize }> {
  const index = new Map<string, { product: CounterProduct; size: CounterSize }>()
  for (const product of products) for (const size of product.sizes) index.set(size.variantId, { product, size })
  return index
}

/**
 * The order priced from the products on the page, before the counter quote
 * answers (or after a change it hasn't answered yet), so quantities and
 * totals follow at once. A size the page doesn't know keeps the last quote's
 * line; problems come only from the server.
 */
export function estimateCounterQuote(items: readonly CartItem[], products: readonly CounterProduct[], taxMode: TaxMode, last: ShopQuote | null = null, { staffPrice = false }: { staffPrice?: boolean } = {}): ShopQuote {
  const index = sizeIndex(products)
  const lastLines = new Map((last?.lines ?? []).map((l) => [quoteLineKey(l), l]))
  const priced: { line: QuoteLine; tax: CounterProduct['tax'] }[] = []
  for (const item of items) {
    const known = index.get(item.variantId)
    const before = lastLines.get(itemKey(item))
    if (known) {
      const { product, size } = known
      const bundle = product.kind === 'bundle'
      const keep = before && before.quantity === item.quantity ? before.problem : null
      // Slice 8: "Staff price" ticked, the size's staff price (the catalogue's own number); a code waits for the server.
      const staff = staffPrice ? counterStaffPrice(size) : null
      priced.push({
        tax: product.tax,
        line: {
          variantId: item.variantId,
          productId: product.productId,
          name: product.name,
          sizeLabel: !bundle && (product.hasSizes || product.options.length > 0) ? size.label : null,
          thumbUrl: product.thumbUrl,
          unitPriceCents: size.priceCents,
          quantity: item.quantity,
          amountCents: (staff ?? size.priceCents) * item.quantity,
          ...(staff !== null ? { listAmountCents: size.priceCents * item.quantity, discountCents: (size.priceCents - staff) * item.quantity, discountLabel: STAFF_PRICE_LABEL } : {}),
          maxQuantity: bundle ? bundleLineMax(item, product, items, products) : sizeMax(size),
          problem: keep,
          ...(bundle
            ? {
                kind: 'bundle' as const,
                parts: estimateParts((product.items ?? []).map((i) => ({ ...i, variants: i.sizes })), item.choices, item.quantity).map((part) => ({
                  ...part,
                  problem: keep ? before?.parts?.find((b) => b.itemId === part.itemId)?.problem ?? null : null,
                })),
              }
            : {}),
        },
      })
    } else if (before) {
      const line: QuoteLine = { ...before, quantity: item.quantity, amountCents: before.unitPriceCents * item.quantity }
      if (typeof before.listAmountCents === 'number') Object.assign(line, { listAmountCents: null, discountCents: 0, discountLabel: null })
      priced.push({ tax: null, line })
    }
  }
  const counted = priced.filter((p) => !p.line.problem)
  const taxed = linesWithTax(counted.map((p) => ({ amountCents: p.line.amountCents, tax: p.tax })), taxMode)
  const off = discountTotalsOf(counted.map((p) => p.line))
  return {
    lines: priced.map((p) => p.line),
    subtotalCents: taxed.subtotalCents,
    taxCents: taxed.taxes.reduce((sum, t) => sum + t.cents, 0),
    taxSummary: taxed.taxes,
    totalCents: taxed.totalCents,
    canOrder: priced.length > 0 && priced.length === items.length && counted.length === priced.length,
    ...(off ?? {}),
  }
}

// ─── Who it's for, how it's handed over and paid ─────────────────────

/** A student found by name, or someone typed in who isn't one. */
export type CounterWho = 'student' | 'other'

export type CounterPay = OfficePaymentKind | 'card_link' | 'later'

export interface CounterDraft {
  who: CounterWho
  /** The student found, when `who` is student. */
  student: CounterStudent | null
  /** For a student: the buyer (a guardian, or typed). For someone else: them. */
  name: string
  email: string
  phone: string
  handover: CounterHandover
  pay: CounterPay
  /** What was received, as typed; null follows the total. */
  amountText: string | null
  /** With the payment ("Cheque 1043"). */
  payNote: string
  /** The office's note on the order. */
  note: string
}

/** A fresh counter order: for a student, taken now, paid in cash (the usual at a counter). */
export const newCounterDraft = (): CounterDraft => ({
  who: 'student',
  student: null,
  name: '',
  email: '',
  phone: '',
  handover: 'now',
  pay: 'cash',
  amountText: null,
  payNote: '',
  note: '',
})

export const WHO_PROBLEM = 'Add who it’s for.'
export const BUYER_PROBLEM = 'Add the name of the person paying.'
export const EMAIL_PROBLEM = 'That doesn’t look like an email address.'
export const SEND_HOME_PROBLEM = 'Only an order for a student can be sent home with them.'
export const NOTHING_TO_ORDER = 'Add something to the order first.'

export const HANDOVER_CHOICES: readonly { value: CounterHandover; label: string; hint: string }[] = [
  { value: 'now', label: 'They’re taking it now', hint: 'Every item is marked handed over.' },
  { value: 'pickup', label: 'Pickup later', hint: 'It waits for them at the office.' },
  { value: 'send_home', label: 'Sent home', hint: 'With the student.' },
]

export const PAID_NOW: readonly OfficePaymentKind[] = ['cash', 'cheque', 'other']
export const isPaidNow = (pay: CounterPay): pay is OfficePaymentKind => (PAID_NOW as readonly string[]).includes(pay)

/** The ways to pay, with what each means. `holdDays` from the shop's settings. */
export function payChoices(holdDays: number): { value: CounterPay; label: string; hint: string }[] {
  return [
    { value: 'cash', label: 'Cash', hint: 'Paid now.' },
    { value: 'cheque', label: 'Cheque', hint: 'Paid now.' },
    { value: 'other', label: 'Other', hint: 'Paid now, another way.' },
    { value: 'card_link', label: 'Card on their phone', hint: 'They scan a code and pay on their own phone.' },
    { value: 'later', label: 'Pay later', hint: `At the office. It’s held for ${holdDays} ${holdDays === 1 ? 'day' : 'days'}.` },
  ]
}

/** Their guardians with a name, once each, to offer as the buyer. */
export function guardianChoices(student: Pick<CounterStudent, 'guardians'> | null | undefined): CounterGuardian[] {
  const seen = new Set<string>()
  const list: CounterGuardian[] = []
  for (const g of student?.guardians ?? []) {
    const name = g.name?.trim()
    if (!name) continue
    const key = `${name.toLowerCase()}|${(g.email ?? '').trim().toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    list.push({ name, email: g.email?.trim() || null })
  }
  return list
}

/** Whether a guardian is the one filled in as the buyer. */
export const isChosenGuardian = (d: Pick<CounterDraft, 'name' | 'email'>, g: CounterGuardian): boolean =>
  d.name.trim().toLowerCase() === g.name.toLowerCase() && d.email.trim().toLowerCase() === (g.email ?? '').toLowerCase()

/** Fills the buyer from a guardian. */
export const chooseGuardian = (d: CounterDraft, g: CounterGuardian): CounterDraft => ({ ...d, name: g.name, email: g.email ?? '' })

/**
 * A student found: they're who it's for, and with nobody typed in yet as the
 * buyer, their first guardian is (one tap changes it).
 */
export function pickStudent(d: CounterDraft, student: CounterStudent): CounterDraft {
  const next: CounterDraft = { ...d, who: 'student', student }
  const first = guardianChoices(student)[0]
  if (first && !d.name.trim() && !d.email.trim()) return chooseGuardian(next, first)
  return next
}

/** A student or someone else. Someone else can't have it sent home (there's no student to send it with). */
export function setWho(d: CounterDraft, who: CounterWho): CounterDraft {
  if (who === d.who) return d
  return { ...d, who, student: who === 'other' ? null : d.student, handover: who === 'other' && d.handover === 'send_home' ? 'pickup' : d.handover }
}

/** What was received: the total unless another amount was typed (null when it can't be read). */
export const amountCents = (d: Pick<CounterDraft, 'amountText'>, totalCents: number): number | null =>
  d.amountText === null ? totalCents : parseDollars(d.amountText)

/** "Leaves $11.02 to pay at the office." for a part payment, or null. */
export function partPaymentLine(d: Pick<CounterDraft, 'pay' | 'amountText'>, totalCents: number): string | null {
  if (!isPaidNow(d.pay)) return null
  const cents = amountCents(d, totalCents)
  if (cents === null || cents <= 0 || cents >= totalCents) return null
  return `Leaves ${formatCents(totalCents - cents)} to pay at the office.`
}

export type CounterField = 'items' | 'who' | 'name' | 'email' | 'phone' | 'handover' | 'pay' | 'amount' | 'payNote' | 'note'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** What to fix before Place order, beside each part. Mirrors the server's checks; it decides. */
export function counterProblems(
  d: CounterDraft,
  { lineCount, totalCents, canTakeCards }: { lineCount: number; totalCents: number; canTakeCards: boolean },
): Partial<Record<CounterField, string>> {
  const p: Partial<Record<CounterField, string>> = {}
  if (lineCount === 0) p.items = NOTHING_TO_ORDER
  const name = d.name.trim()
  if (d.who === 'student') {
    if (!d.student) p.who = WHO_PROBLEM
    if (!name) p.name = BUYER_PROBLEM
  } else if (!name) p.who = WHO_PROBLEM
  if (name.length > BUYER_NAME_MAX) p[d.who === 'student' ? 'name' : 'who'] = `Keep the name to ${BUYER_NAME_MAX} characters.`
  const email = d.email.trim()
  if (email && (email.length > EMAIL_MAX || !EMAIL_RE.test(email))) p.email = EMAIL_PROBLEM
  if (d.phone.trim().length > PHONE_MAX) p.phone = `Keep the phone number to ${PHONE_MAX} characters.`
  if (d.handover === 'send_home' && d.who !== 'student') p.handover = SEND_HOME_PROBLEM
  if (d.pay === 'card_link' && !canTakeCards) p.pay = PAYMENTS_UNAVAILABLE
  if (isPaidNow(d.pay) && lineCount > 0) {
    const cents = amountCents(d, totalCents)
    if (cents === null || cents <= 0) p.amount = 'Enter the amount received.'
    else if (cents > totalCents) p.amount = `That’s more than the total. It’s ${formatCents(totalCents)}.`
  }
  if (d.payNote.trim().length > PAYMENT_NOTE_MAX) p.payNote = `Keep the note to ${PAYMENT_NOTE_MAX} characters.`
  if (d.note.trim().length > OFFICE_NOTE_MAX) p.note = `Keep the note to ${OFFICE_NOTE_MAX.toLocaleString('en-CA')} characters.`
  return p
}

const orNull = (text: string): string | null => text.trim() || null

/** The body of POST /shop/orders. Check counterProblems first. */
export function counterOrderBody(
  d: CounterDraft,
  items: readonly CartItem[],
  { clientKey, expectedTotalCents, code, staffPrice = false }: { clientKey: string; expectedTotalCents: number; code?: string; staffPrice?: boolean },
): CounterOrder {
  const studentId = d.who === 'student' && d.student ? d.student.studentId : null
  let payment: CounterPayment
  if (isPaidNow(d.pay)) {
    const cents = d.amountText === null ? null : parseDollars(d.amountText)
    payment = { method: d.pay, ...(cents !== null ? { amountCents: cents } : {}), note: orNull(d.payNote) }
  } else payment = { method: d.pay }
  return {
    clientKey,
    items: items.map((i) => ({
      variantId: i.variantId,
      quantity: i.quantity,
      ...(studentId ? { studentId } : {}),
      ...(i.choices && i.choices.length > 0 ? { choices: i.choices.map((c) => ({ itemId: c.itemId, variantId: c.variantId })) } : {}),
    })),
    buyer: { name: d.name.trim(), email: orNull(d.email)?.toLowerCase() ?? null, phone: orNull(d.phone) },
    student: d.who === 'other' ? { name: d.name.trim(), grade: null } : null,
    handover: d.handover,
    payment,
    note: orNull(d.note),
    expectedTotalCents,
    // Slice 8: sent only when used, so an order without them reads as before.
    ...(code ? { code } : {}),
    ...(staffPrice ? { staffPrice: true } : {}),
  }
}

/**
 * What one attempt is: the whole body but its key. A new attempt (a new
 * clientKey) starts once any of it changes, so a retry after a lost answer
 * gets the first order back, never a different one.
 */
export const attemptSignature = (body: CounterOrder): string => JSON.stringify({ ...body, clientKey: '' })

/** Where a refused order's message belongs (a 400's own sentence), or null to show it above Place order. */
export function counterErrorPlace(message: string): CounterField | null {
  const m = message.toLowerCase()
  if (/sent home|pickup|handed over|hand it over/.test(m)) return 'handover'
  if (/who it.s for|student/.test(m)) return 'who'
  if (/e-?mail/.test(m)) return 'email'
  if (/phone/.test(m)) return 'phone'
  if (/card|stripe/.test(m)) return 'pay'
  if (/amount|more than|received/.test(m)) return 'amount'
  if (/\bnote\b/.test(m)) return 'note'
  if (/\bname\b|paying|buyer/.test(m)) return 'name'
  return null
}

const PAID_WORDS: Record<OfficePaymentKind, string> = { cash: 'cash', cheque: 'by cheque', other: 'paid' }

/** The main button: "Place order · $61.02 cash", "Place order and show the code", "Place order · pay later". */
export function placeLabel(d: Pick<CounterDraft, 'pay' | 'amountText'>, totalCents: number): string {
  if (isPaidNow(d.pay)) {
    const cents = amountCents(d, totalCents)
    return cents && cents > 0 ? `Place order · ${formatCents(cents)} ${PAID_WORDS[d.pay]}` : 'Place order'
  }
  if (d.pay === 'card_link') return 'Place order and show the code'
  return 'Place order · pay later'
}

/** The toast once it's placed. */
export function placedMessage(order: Pick<ShopOrderDetail, 'orderNumber' | 'amountPaidCents'>, d: Pick<CounterDraft, 'pay' | 'handover'>): string {
  const head = `Order #${order.orderNumber} placed.`
  const given = d.handover === 'now' ? ' Everything is handed over.' : ''
  if (isPaidNow(d.pay)) {
    const kind = d.pay === 'cash' ? 'Cash' : d.pay === 'cheque' ? 'Cheque' : 'Payment'
    return `${head} ${kind} of ${formatCents(order.amountPaidCents)} recorded.${given}`
  }
  if (d.pay === 'card_link') return `${head} They can scan the code to pay.${given}`
  return `${head} To pay at the office.${given}`
}

/** "3 items" for the phone's bar. */
export const itemCount = (items: readonly CartItem[]): number => items.reduce((sum, i) => sum + i.quantity, 0)

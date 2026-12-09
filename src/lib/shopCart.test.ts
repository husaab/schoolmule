import { describe, expect, it } from 'vitest'
import type { PublicProduct, PublicShop, PublicVariant, QuoteLine, ShopQuote } from '@/services/types/shop'
import {
  CART_MAX_LINES,
  CART_MAX_QUANTITY,
  FULFILMENT_PROBLEM,
  STUDENT_NAME_PROBLEM,
  ORDER_CANCELLED,
  addItem,
  applyQuoteFix,
  applyQuoteFixes,
  cancelledSentence,
  cardSubtitle,
  cartCount,
  cartIsFull,
  cartSignature,
  cartStorageKey,
  checkoutErrorPlace,
  checkoutProblems,
  createCartStore,
  estimateQuote,
  fromPriceLabel,
  fulfilmentChoices,
  getItLabel,
  gotItLabel,
  heldUntilLabel,
  holdNote,
  itemHandedOverLabel,
  itemsLabel,
  lineTitle,
  longDay,
  mergeCarts,
  newCheckoutDraft,
  newClientKey,
  normalizeCart,
  orderByLabel,
  orderChip,
  orderItemDetail,
  orderStepDays,
  orderSteps,
  parseCart,
  payAtOfficeLabel,
  payChoices,
  placeOrderBody,
  placeOrderLabel,
  productBadge,
  productHref,
  quantityOf,
  quoteFix,
  quoteProblemCount,
  removeItem,
  roomFor,
  setItemQuantity,
  shopHref,
  signInHref,
  startingVariant,
  stockNote,
  taxNoteLabel,
  applyFix,
  assignChild,
  assignEveryone,
  canOrderVariant,
  cartForViewer,
  cartLineDetail,
  childSplit,
  itemKey,
  lineFixes,
  lineKey,
  moveLine,
  quoteItems,
  quoteLineKey,
  removeCartLine,
  setChildQuantity,
  setLineQuantity,
  unassignedSizes,
  withoutChooseChild,
  type CartItem,
  type CartStorage,
  type CheckoutDraft,
} from './shopCart'

// ─── Fixtures ────────────────────────────────────────────────────────

const variant = (over: Partial<PublicVariant> = {}): PublicVariant => ({
  variantId: 'v1', label: 'One size', priceCents: 1200, stock: 'in', left: null, maxQuantity: 5, ...over,
})

const product = (over: Partial<PublicProduct> = {}): PublicProduct => ({
  productId: 'p1',
  name: 'Agenda',
  description: null,
  categoryId: null,
  images: [],
  hasSizes: false,
  variants: [variant()],
  priceRange: { minCents: 1200, maxCents: 1200 },
  tax: null,
  maxPerOrder: 5,
  orderBy: null,
  availabilityNote: null,
  blocked: null,
  ...over,
})

const polo = product({
  productId: 'polo',
  name: 'Polo shirt, navy',
  hasSizes: true,
  images: [{ url: 'big.jpg', thumbUrl: 'thumb.jpg', alt: null }],
  tax: { name: 'HST', rateMilli: 13000 },
  variants: [
    variant({ variantId: 'ys', label: 'Youth S', priceCents: 2400, maxQuantity: 10 }),
    variant({ variantId: 'ym', label: 'Youth M', priceCents: 2400, stock: 'low', left: 2, maxQuantity: 2 }),
    variant({ variantId: 'yl', label: 'Youth L', priceCents: 2400, stock: 'out', maxQuantity: 0 }),
    variant({ variantId: 'al', label: 'Adult L', priceCents: 2700, maxQuantity: 10 }),
  ],
  priceRange: { minCents: 2400, maxCents: 2700 },
})

const shop = (over: Partial<PublicShop> = {}): PublicShop => ({
  open: true,
  preview: false,
  schoolName: 'Maple Grove Academy',
  schoolSlug: 'maple-grove',
  name: 'Maple Grove Shop',
  intro: null,
  closedMessage: null,
  viewer: { signedIn: false, name: null, email: null, children: [] },
  whoCanOrder: 'anyone',
  fulfilment: { pickup: true, sendHome: true, pickupNote: null },
  paying: { card: true, office: true, holdDays: 7, testMode: false },
  canTakeOrders: true,
  taxMode: 'added',
  categories: [],
  products: [polo, product()],
  ...over,
})

const line = (over: Partial<QuoteLine> = {}): QuoteLine => ({
  variantId: 'ys', productId: 'polo', name: 'Polo shirt, navy', sizeLabel: 'Youth S', thumbUrl: null,
  unitPriceCents: 2400, quantity: 1, amountCents: 2400, maxQuantity: 10, problem: null, ...over,
})

/** A localStorage stand-in; `broken` makes every call throw, like a blocked one. */
function fakeStorage(broken = false): CartStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  const guard = () => { if (broken) throw new Error('SecurityError') }
  return {
    data,
    getItem: (k) => { guard(); return data.has(k) ? data.get(k)! : null },
    setItem: (k, v) => { guard(); data.set(k, v) },
    removeItem: (k) => { guard(); data.delete(k) },
  }
}

// ─── The cart ────────────────────────────────────────────────────────

describe('the cart', () => {
  it('reads what was stored as a clean cart', () => {
    expect(normalizeCart([{ variantId: 'a', quantity: 2 }, { variantId: 'b', quantity: 1 }])).toEqual([
      { variantId: 'a', quantity: 2 },
      { variantId: 'b', quantity: 1 },
    ])
    // The same size twice is added up; junk is dropped.
    expect(normalizeCart([{ variantId: 'a', quantity: 2 }, { variantId: 'a', quantity: 3 }, { variantId: '', quantity: 1 }, { variantId: 'x y', quantity: 1 }, null, 'a'])).toEqual([
      { variantId: 'a', quantity: 5 },
    ])
    expect(normalizeCart([{ variantId: 'a', quantity: 0 }, { variantId: 'b', quantity: -2 }, { variantId: 'c', quantity: '2' }, { variantId: 'd', quantity: NaN }])).toEqual([])
    expect(normalizeCart([{ variantId: 'a', quantity: 2.7 }, { variantId: 'b', quantity: 500 }])).toEqual([
      { variantId: 'a', quantity: 2 },
      { variantId: 'b', quantity: CART_MAX_QUANTITY },
    ])
    expect(normalizeCart({ items: [{ variantId: 'a', quantity: 1 }] })).toEqual([{ variantId: 'a', quantity: 1 }])
    expect(normalizeCart('nonsense')).toEqual([])
    const many = Array.from({ length: 30 }, (_, i) => ({ variantId: `v${i}`, quantity: 1 }))
    expect(normalizeCart(many)).toHaveLength(CART_MAX_LINES)
  })

  it('reads broken JSON as an empty cart', () => {
    expect(parseCart('{not json')).toEqual([])
    expect(parseCart(null)).toEqual([])
    expect(parseCart('')).toEqual([])
    expect(parseCart('[{"variantId":"a","quantity":1}]')).toEqual([{ variantId: 'a', quantity: 1 }])
  })

  it('adds, sets and removes', () => {
    let cart: CartItem[] = []
    cart = addItem(cart, 'a', 2)
    cart = addItem(cart, 'b', 1)
    cart = addItem(cart, 'a', 1)
    expect(cart).toEqual([{ variantId: 'a', quantity: 3 }, { variantId: 'b', quantity: 1 }])
    expect(cartCount(cart)).toBe(4)
    expect(quantityOf(cart, 'a')).toBe(3)
    expect(quantityOf(cart, 'zzz')).toBe(0)
    expect(setItemQuantity(cart, 'a', 1)).toEqual([{ variantId: 'a', quantity: 1 }, { variantId: 'b', quantity: 1 }])
    expect(setItemQuantity(cart, 'a', 0)).toEqual([{ variantId: 'b', quantity: 1 }])
    expect(removeItem(cart, 'b')).toEqual([{ variantId: 'a', quantity: 3 }])
    expect(addItem(cart, 'c', 0)).toEqual(cart)
  })

  it('never adds past the size’s limit', () => {
    expect(addItem([], 'a', 5, 3)).toEqual([{ variantId: 'a', quantity: 3 }])
    expect(addItem([{ variantId: 'a', quantity: 2 }], 'a', 5, 3)).toEqual([{ variantId: 'a', quantity: 3 }])
    // A quantity already above a lower limit (the stock fell) isn't cut here; the quote says so.
    expect(addItem([{ variantId: 'a', quantity: 4 }], 'a', 1, 3)).toEqual([{ variantId: 'a', quantity: 4 }])
  })

  it('takes at most 20 sizes', () => {
    const full = Array.from({ length: CART_MAX_LINES }, (_, i) => ({ variantId: `v${i}`, quantity: 1 }))
    expect(cartIsFull(full, 'new')).toBe(true)
    expect(cartIsFull(full, 'v3')).toBe(false)
    expect(addItem(full, 'new', 1)).toHaveLength(CART_MAX_LINES)
    expect(quantityOf(addItem(full, 'v3', 1), 'v3')).toBe(2)
  })

  it('merges two carts', () => {
    expect(mergeCarts([{ variantId: 'a', quantity: 1 }], [{ variantId: 'a', quantity: 2 }, { variantId: 'b', quantity: 1 }])).toEqual([
      { variantId: 'a', quantity: 3 },
      { variantId: 'b', quantity: 1 },
    ])
  })

  it('gives the same cart the same signature', () => {
    expect(cartSignature([{ variantId: 'a', quantity: 1 }, { variantId: 'b', quantity: 2 }])).toBe('a:1|b:2')
    expect(cartSignature([])).toBe('')
  })
})

describe('the cart store', () => {
  it('keeps one cart per school in storage', () => {
    const storage = fakeStorage()
    const store = createCartStore('Maple-Grove', storage)
    expect(store.get()).toEqual([])
    store.set([{ variantId: 'a', quantity: 2 }])
    expect(storage.data.get(cartStorageKey('maple-grove'))).toBe('[{"variantId":"a","quantity":2}]')
    expect(createCartStore('maple-grove', storage).get()).toEqual([{ variantId: 'a', quantity: 2 }])
    expect(createCartStore('other-school', storage).get()).toEqual([])
    store.clear()
    expect(storage.data.has(cartStorageKey('maple-grove'))).toBe(false)
  })

  it('tells listeners, and returns the same array until the cart changes', () => {
    const store = createCartStore('listen', fakeStorage())
    let calls = 0
    const stop = store.subscribe(() => { calls += 1 })
    const before = store.get()
    expect(store.get()).toBe(before)
    store.set([{ variantId: 'a', quantity: 1 }])
    expect(calls).toBe(1)
    expect(store.get()).not.toBe(before)
    stop()
    store.set([])
    expect(calls).toBe(1)
  })

  it('survives a broken localStorage by keeping the cart in memory', () => {
    const store = createCartStore('broken-school', fakeStorage(true))
    expect(store.get()).toEqual([])
    store.set([{ variantId: 'a', quantity: 1 }])
    expect(store.get()).toEqual([{ variantId: 'a', quantity: 1 }])
    // Another page of the same visit finds it too.
    expect(createCartStore('broken-school', fakeStorage(true)).get()).toEqual([{ variantId: 'a', quantity: 1 }])
  })

  it('works with no storage at all', () => {
    const store = createCartStore('no-storage', null)
    store.set([{ variantId: 'b', quantity: 3 }])
    expect(createCartStore('no-storage', null).get()).toEqual([{ variantId: 'b', quantity: 3 }])
  })

  it('reads junk in storage as an empty cart', () => {
    const storage = fakeStorage()
    storage.data.set(cartStorageKey('junk'), '{"items": "nope"')
    expect(createCartStore('junk', storage).get()).toEqual([])
  })

  it('picks up another tab’s change on refresh, and only tells when it changed', () => {
    const storage = fakeStorage()
    const store = createCartStore('tabs', storage)
    let calls = 0
    store.subscribe(() => { calls += 1 })
    store.refresh()
    expect(calls).toBe(0)
    storage.data.set(cartStorageKey('tabs'), '[{"variantId":"z","quantity":4}]')
    store.refresh()
    expect(calls).toBe(1)
    expect(store.get()).toEqual([{ variantId: 'z', quantity: 4 }])
  })
})

// ─── Quotes ──────────────────────────────────────────────────────────

describe('a quote’s fixes', () => {
  const limited = line({ variantId: 'ym', quantity: 3, problem: { code: 'LIMITED', message: 'Only 2 left.', availableQuantity: 2 } })
  const gone = line({ variantId: 'old', name: 'This item', problem: { code: 'GONE', message: 'This item is no longer in the shop.' } })

  it('lowers to what is left, or removes', () => {
    expect(quoteFix(limited)).toEqual({ kind: 'lower', quantity: 2, label: 'Change to 2' })
    expect(quoteFix(gone)).toEqual({ kind: 'remove', label: 'Remove' })
    expect(quoteFix(line({ problem: { code: 'SOLD_OUT', message: 'Sold out.' } }))).toEqual({ kind: 'remove', label: 'Remove' })
    expect(quoteFix(line({ problem: { code: 'CLOSED', message: 'Ordering has closed for this.' } }))?.kind).toBe('remove')
    expect(quoteFix(line({ problem: { code: 'SIGN_IN', message: 'Sign in to order this.' } }))?.kind).toBe('remove')
    expect(quoteFix(line({ problem: { code: 'LIMITED', message: 'Sold out.', availableQuantity: 0 } }))?.kind).toBe('remove')
    expect(quoteFix(line())).toBeNull()
  })

  it('applies one fix, or all of them', () => {
    const cart = [{ variantId: 'ym', quantity: 3 }, { variantId: 'old', quantity: 1 }, { variantId: 'ys', quantity: 1 }]
    expect(applyQuoteFix(cart, limited)).toEqual([{ variantId: 'ym', quantity: 2 }, { variantId: 'old', quantity: 1 }, { variantId: 'ys', quantity: 1 }])
    expect(applyQuoteFix(cart, line())).toEqual(cart)
    const quote = { lines: [limited, gone, line()] }
    expect(applyQuoteFixes(cart, quote)).toEqual([{ variantId: 'ym', quantity: 2 }, { variantId: 'ys', quantity: 1 }])
    expect(quoteProblemCount(quote)).toBe(2)
    expect(quoteProblemCount(null)).toBe(0)
  })

  it('estimates the cart from the shop at once, with tax worked out per line', () => {
    const est = estimateQuote([{ variantId: 'ys', quantity: 2 }, { variantId: 'v1', quantity: 1 }], shop())
    expect(est.lines.map((l) => [l.name, l.sizeLabel, l.amountCents])).toEqual([
      ['Polo shirt, navy', 'Youth S', 4800],
      ['Agenda', null, 1200],
    ])
    expect(est.lines[0].thumbUrl).toBe('thumb.jpg')
    expect(est.subtotalCents).toBe(6000)
    expect(est.taxCents).toBe(624) // 13% of $48.00
    expect(est.totalCents).toBe(6624)
    expect(est.canOrder).toBe(true)

    const included = estimateQuote([{ variantId: 'ys', quantity: 1 }], shop({ taxMode: 'included' }))
    expect(included.totalCents).toBe(2400)
    expect(included.taxSummary[0]).toMatchObject({ name: 'HST', included: true, cents: 276 })
  })

  it('keeps the last quote’s problem while the quantity is unchanged, and a gone size’s line', () => {
    const last: ShopQuote = {
      lines: [
        line({ variantId: 'ym', sizeLabel: 'Youth M', quantity: 3, amountCents: 7200, problem: { code: 'LIMITED', message: 'Only 2 left.', availableQuantity: 2 } }),
        line({ variantId: 'gone', name: 'This item', sizeLabel: null, unitPriceCents: 900, quantity: 1, amountCents: 900, problem: { code: 'GONE', message: 'This item is no longer in the shop.' } }),
      ],
      subtotalCents: 0, taxCents: 0, taxSummary: [], totalCents: 0, canOrder: false,
    }
    const same = estimateQuote([{ variantId: 'ym', quantity: 3 }, { variantId: 'gone', quantity: 1 }], shop(), last)
    expect(same.lines.map((l) => l.problem?.code)).toEqual(['LIMITED', 'GONE'])
    expect(same.canOrder).toBe(false)
    expect(same.totalCents).toBe(0)
    // Lowered: the problem waits for the server.
    const lowered = estimateQuote([{ variantId: 'ym', quantity: 2 }], shop(), last)
    expect(lowered.lines[0].problem).toBeNull()
    expect(lowered.lines[0].amountCents).toBe(4800)
  })

  it('waits for the server for a size it can’t price', () => {
    const est = estimateQuote([{ variantId: 'ys', quantity: 1 }, { variantId: 'mystery', quantity: 1 }], shop())
    expect(est.lines).toHaveLength(1)
    expect(est.canOrder).toBe(false)
    expect(estimateQuote([], shop()).canOrder).toBe(false)
    expect(estimateQuote([{ variantId: 'ys', quantity: 1 }], null).lines).toEqual([])
  })
})

// ─── Words ───────────────────────────────────────────────────────────

describe('the shop’s words', () => {
  it('prices a card', () => {
    expect(fromPriceLabel({ minCents: 2400, maxCents: 2400 })).toBe('$24.00')
    expect(fromPriceLabel({ minCents: 2800, maxCents: 4200 })).toBe('From $28.00')
    expect(fromPriceLabel(null)).toBe('')
    expect(itemsLabel(1)).toBe('1 item')
    expect(itemsLabel(3)).toBe('3 items')
  })

  it('says whether tax is on top or in the price', () => {
    expect(taxNoteLabel({ name: 'HST' }, 'added')).toBe('plus HST')
    expect(taxNoteLabel({ name: 'HST' }, 'included')).toBe('HST included')
    expect(taxNoteLabel(null, 'added')).toBeNull()
  })

  it('never shows a stock number above 3', () => {
    expect(stockNote({ stock: 'low', left: 2 })).toBe('Only 2 left')
    expect(stockNote({ stock: 'low', left: 1 })).toBe('Only 1 left')
    expect(stockNote({ stock: 'low', left: 9 })).toBe('Only a few left')
    expect(stockNote({ stock: 'out', left: null })).toBe('Sold out')
    expect(stockNote({ stock: 'in', left: null })).toBeNull()
  })

  it('writes a card’s line under the name', () => {
    expect(cardSubtitle(polo)).toBe('Youth S to Adult L')
    expect(cardSubtitle(product())).toBe('One size')
    expect(cardSubtitle({ ...polo, availabilityNote: 'Arrives the week of January 12' })).toBe('Arrives the week of January 12')
    expect(cardSubtitle({ ...polo, variants: [polo.variants[0]] })).toBe('Youth S')
  })

  it('picks the one badge that matters most', () => {
    expect(productBadge({ ...polo, blocked: 'closed' })).toEqual({ label: 'Ordering closed', tone: 'muted' })
    expect(productBadge({ ...polo, blocked: 'sold_out' })?.label).toBe('Sold out')
    expect(productBadge({ ...polo, blocked: 'sign_in' })).toEqual({ label: 'Sign in to order', tone: 'info' })
    expect(productBadge(polo)).toEqual({ label: 'Only 2 left in Youth M', tone: 'warn' })
    expect(productBadge(product({ variants: [variant({ stock: 'low', left: 1 })] }))?.label).toBe('Only 1 left')
    const twoLow = { ...polo, variants: [variant({ variantId: 'a', label: 'S', stock: 'low', left: 1 }), variant({ variantId: 'b', label: 'M', stock: 'low', left: 3 })] }
    expect(productBadge(twoLow)?.label).toBe('Some sizes almost gone')
    const onlyOneLeftOpen = { ...polo, variants: [variant({ variantId: 'a', label: 'S', stock: 'out' }), variant({ variantId: 'b', label: 'M', stock: 'low', left: 3 })] }
    expect(productBadge(onlyOneLeftOpen)?.label).toBe('Only 3 left')
    expect(productBadge(product({ orderBy: '2026-12-05' }))).toEqual({ label: 'Order by Dec 5', tone: 'warn' })
    expect(productBadge(product())).toBeNull()
  })

  it('writes dates without shifting them', () => {
    expect(longDay('2026-12-05')).toBe('Saturday, December 5')
    expect(orderByLabel('2026-12-05')).toBe('Order by Saturday, December 5')
  })

  it('starts a product page on the only size that can be ordered', () => {
    expect(startingVariant(product())?.variantId).toBe('v1')
    expect(startingVariant(polo)).toBeNull()
    expect(startingVariant({ ...polo, variants: [polo.variants[2], polo.variants[3]] })?.variantId).toBe('al')
  })

  it('knows how many more fit in the cart', () => {
    expect(roomFor(polo.variants[1], [{ variantId: 'ym', quantity: 1 }])).toBe(1)
    expect(roomFor(polo.variants[1], [{ variantId: 'ym', quantity: 5 }])).toBe(0)
    expect(roomFor(polo.variants[0], [])).toBe(10)
  })

  it('builds the shop’s links', () => {
    expect(shopHref('maple-grove')).toBe('/maple-grove/shop')
    expect(shopHref('maple-grove', 'cart')).toBe('/maple-grove/shop/cart')
    expect(productHref('maple-grove', 'p 1')).toBe('/maple-grove/shop/p%201')
    expect(signInHref('/maple-grove/shop/polo')).toBe('/login?next=%2Fmaple-grove%2Fshop%2Fpolo')
    expect(lineTitle('Polo shirt, navy', 'Youth M')).toBe('Polo shirt, navy · Youth M')
    expect(lineTitle('Agenda', null)).toBe('Agenda')
  })
})

// ─── Checkout ────────────────────────────────────────────────────────

describe('checkout', () => {
  const parent = shop({
    viewer: {
      signedIn: true, name: 'Layla Haddad', email: 'layla@example.com',
      children: [{ studentId: 's-noor', name: 'Noor', grade: '5' }, { studentId: 's-zayd', name: 'Zayd', grade: '2' }],
    },
  })
  const filled = (over: Partial<CheckoutDraft> = {}): CheckoutDraft => ({
    name: 'Omar Ali', email: 'Omar@Example.com ', phone: '', studentName: 'Sara Ali', studentGrade: '5', note: '',
    fulfilment: 'pickup', method: 'card', ...over,
  })

  it('offers only what the school offers', () => {
    expect(fulfilmentChoices(shop())).toEqual(['pickup', 'send_home'])
    expect(fulfilmentChoices(shop({ fulfilment: { pickup: false, sendHome: true, pickupNote: null } }))).toEqual(['send_home'])
    expect(payChoices(shop())).toEqual(['card', 'office'])
    expect(payChoices(shop({ paying: { card: false, office: true, holdDays: 7, testMode: false } }))).toEqual(['office'])
  })

  it('starts with a signed-in parent’s details and the only choices made', () => {
    expect(newCheckoutDraft(parent)).toMatchObject({ name: 'Layla Haddad', email: 'layla@example.com', fulfilment: '', method: 'card' })
    expect(newCheckoutDraft(shop()).name).toBe('')
    const oneWay = shop({ fulfilment: { pickup: true, sendHome: false, pickupNote: null }, paying: { card: false, office: true, holdDays: 7, testMode: false } })
    expect(newCheckoutDraft(oneWay)).toMatchObject({ fulfilment: 'pickup', method: 'office' })
  })

  it('says what to fix, in the server’s words where it has them', () => {
    expect(checkoutProblems(filled(), { guest: true })).toEqual({})
    const empty = checkoutProblems(filled({ name: ' ', email: '', studentName: '', fulfilment: '', method: '' }), { guest: true })
    expect(empty).toMatchObject({ name: 'Add your name.', studentName: STUDENT_NAME_PROBLEM, fulfilment: FULFILMENT_PROBLEM })
    expect(empty.email).toBeTruthy()
    expect(empty.method).toBeTruthy()
    expect(checkoutProblems(filled({ email: 'omar@' }), { guest: true }).email).toBe('That doesn’t look like an email address.')
    expect(checkoutProblems(filled({ phone: '1'.repeat(31), studentGrade: 'x'.repeat(21), note: 'n'.repeat(501) }), { guest: true })).toMatchObject({
      phone: expect.any(String), studentGrade: expect.any(String), note: expect.any(String),
    })
    // A signed-in parent names no student, but says who each item is for (the sizes still to choose).
    const cart: CartItem[] = [{ variantId: 'ys', quantity: 1, studentId: 's-noor' }, { variantId: 'al', quantity: 1, studentId: null }, { variantId: 'v1', quantity: 1 }]
    const forKids = checkoutProblems(filled({ studentName: '' }), { guest: false, childLines: unassignedSizes(cart) })
    expect(forKids).toEqual({ 'child:v1': 'Choose who this is for.' })
  })

  it('builds the order to send', () => {
    const items = [{ variantId: 'ys', quantity: 2 }, { variantId: 'v1', quantity: 1 }]
    const guest = placeOrderBody(filled({ phone: ' 416 555 0100 ', note: '  ' }), items, { clientKey: 'k', guest: true, expectedTotalCents: 6624, ui: 'embedded' })
    expect(guest).toEqual({
      clientKey: 'k',
      items: [{ variantId: 'ys', quantity: 2 }, { variantId: 'v1', quantity: 1 }],
      buyer: { name: 'Omar Ali', email: 'omar@example.com', phone: '416 555 0100' },
      student: { name: 'Sara Ali', grade: '5' },
      fulfilment: 'pickup',
      method: 'card',
      note: null,
      expectedTotalCents: 6624,
      ui: 'embedded',
      website: '',
    })
    // Who each line is for is on the cart's lines; the same size can be sent twice, for two children.
    const theirs: CartItem[] = [{ variantId: 'ys', quantity: 1, studentId: 's-noor' }, { variantId: 'ys', quantity: 1, studentId: 's-zayd' }, { variantId: 'v1', quantity: 1, studentId: null }]
    const mine = placeOrderBody(filled({ method: 'office' }), theirs, { clientKey: 'k', guest: false, expectedTotalCents: 100 })
    expect(mine.items).toEqual([{ variantId: 'ys', quantity: 1, studentId: 's-noor' }, { variantId: 'ys', quantity: 1, studentId: 's-zayd' }, { variantId: 'v1', quantity: 1 }])
    expect(mine.student).toBeUndefined()
    expect(mine.ui).toBeUndefined()
    // A guest never names a child.
    expect(placeOrderBody(filled(), theirs, { clientKey: 'k', guest: true, expectedTotalCents: 100 }).items).toEqual([{ variantId: 'ys', quantity: 1 }, { variantId: 'ys', quantity: 1 }, { variantId: 'v1', quantity: 1 }])
  })

  it('puts a refused order’s sentence beside its field', () => {
    expect(checkoutErrorPlace(FULFILMENT_PROBLEM)).toBe('fulfilment')
    // The server writes its apostrophes straight.
    expect(checkoutErrorPlace("Choose how you'd like to get your order.")).toBe('fulfilment')
    expect(checkoutErrorPlace("Choose how you'd like to pay.")).toBe('method')
    expect(checkoutErrorPlace("Keep the student's name to 120 characters.")).toBe('studentName')
    expect(checkoutErrorPlace('Add your email address so the school can send your receipt.')).toBe('email')
    expect(checkoutErrorPlace(STUDENT_NAME_PROBLEM)).toBe('studentName')
    expect(checkoutErrorPlace('Enter a real email address.')).toBe('email')
    expect(checkoutErrorPlace('Keep the phone number to 30 characters.')).toBe('phone')
    expect(checkoutErrorPlace('Add your name.')).toBe('name')
    expect(checkoutErrorPlace('Something in your cart changed.')).toBeNull()
  })

  it('words the button and the hold', () => {
    expect(placeOrderLabel('card', 8600)).toBe('Place order and pay $86.00')
    expect(placeOrderLabel('office', 8600)).toBe('Place order')
    expect(holdNote(7)).toBe('The office holds your order for 7 days.')
    expect(holdNote(1)).toBe('The office holds your order for 1 day.')
  })

  it('makes a fresh UUID for each attempt', () => {
    const a = newClientKey()
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(newClientKey()).not.toBe(a)
    let n = 0
    const seeded = () => ((n += 0.37) % 1)
    expect(newClientKey(seeded)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

// ─── The order page ──────────────────────────────────────────────────

describe('the order page', () => {
  it('shows where an order stands', () => {
    expect(orderSteps({ status: 'new', fulfilment: 'pickup' })).toEqual([
      { label: 'Received', done: true, current: true },
      { label: 'Ready', done: false, current: false },
      { label: 'Picked up', done: false, current: false },
    ])
    expect(orderSteps({ status: 'ready', fulfilment: 'send_home' }).map((s) => [s.label, s.done, s.current])).toEqual([
      ['Received', true, false], ['Ready', true, true], ['Sent home', false, false],
    ])
    expect(orderSteps({ status: 'handed_over', fulfilment: 'send_home' }).every((s) => s.done)).toBe(true)
    expect(orderSteps({ status: 'awaiting_payment', fulfilment: 'pickup' }).some((s) => s.done)).toBe(false)
  })

  it('names the order’s state', () => {
    expect(orderChip({ status: 'new', method: 'card' }, true)).toEqual({ label: 'Paid', tone: 'good' })
    expect(orderChip({ status: 'new', method: 'office' }, false)).toEqual({ label: 'To pay at the office', tone: 'info' })
    expect(orderChip({ status: 'awaiting_payment', method: 'card' }, false).label).toBe('Waiting for payment')
    expect(orderChip({ status: 'cancelled', method: 'card' }, false).label).toBe('Cancelled')
  })

  it('says how long items are held and what to pay at the office', () => {
    expect(heldUntilLabel('2026-12-01T20:45:00Z', 'America/Toronto')).toBe('Your items are held until 3:45 p.m.')
    expect(payAtOfficeLabel(6102, '2026-12-08T22:00:00Z')).toBe('Pay $61.02 at the office by Tuesday, December 8.')
    expect(payAtOfficeLabel(6102, null)).toBe('Pay $61.02 at the office.')
  })

  it('says how the family gets it, and who each item is for', () => {
    expect(getItLabel({ fulfilment: 'pickup', studentName: 'Noor' })).toBe('Pick it up at the office.')
    expect(getItLabel({ fulfilment: 'send_home', studentName: 'Noor' })).toBe('It will be sent home with Noor.')
    expect(getItLabel({ fulfilment: 'send_home', studentName: null })).toBe('It will be sent home with your child.')
    expect(orderItemDetail({ sizeLabel: 'Youth M', studentName: 'Noor' })).toBe('Youth M · for Noor')
    expect(orderItemDetail({ sizeLabel: null, studentName: null })).toBe('')
  })
})

describe('the order page once the office has it', () => {
  it('says why an order was cancelled', () => {
    expect(cancelledSentence({ cancelReason: 'office' })).toEqual({ text: 'The school cancelled this order.', nothingCharged: true })
    expect(cancelledSentence({ cancelReason: 'hold_expired' })).toEqual({ text: 'This order was cancelled because it wasn’t paid for at the office in time.', nothingCharged: true })
    expect(cancelledSentence({ cancelReason: 'refunded' })).toEqual({ text: 'This order was refunded and cancelled.', nothingCharged: false })
    expect(cancelledSentence({ cancelReason: 'unpaid' }).text).toBe(ORDER_CANCELLED)
    expect(cancelledSentence({ cancelReason: null }).text).toBe(ORDER_CANCELLED)
  })

  it('puts the day each step was reached under it', () => {
    const base = { placedAt: '2026-11-27T15:32:00Z', readyAt: '2026-11-28T14:05:00Z', handedOverAt: '2026-11-28T19:40:00Z' }
    expect(orderStepDays({ ...base, status: 'handed_over' })).toEqual(['Nov 27', 'Nov 28', 'Nov 28'])
    expect(orderStepDays({ ...base, status: 'ready', handedOverAt: null })).toEqual(['Nov 27', 'Nov 28', null])
    // A step not reached shows no day, even if one came back (moved back to New).
    expect(orderStepDays({ ...base, status: 'new', handedOverAt: null })).toEqual(['Nov 27', null, null])
    expect(orderStepDays({ placedAt: base.placedAt, status: 'new' })).toEqual(['Nov 27', null, null])
  })

  it('says it was picked up or sent home once it all was', () => {
    expect(gotItLabel({ fulfilment: 'pickup', studentName: null, status: 'handed_over', handedOverAt: '2026-11-27T19:00:00Z' })).toBe('Picked up on Nov 27.')
    expect(gotItLabel({ fulfilment: 'send_home', studentName: 'Noor', status: 'handed_over', handedOverAt: null })).toBe('Sent home.')
    expect(gotItLabel({ fulfilment: 'send_home', studentName: 'Noor', status: 'ready', handedOverAt: null })).toBe('It will be sent home with Noor.')
  })

  it('says how much of each line has been handed over', () => {
    expect(itemHandedOverLabel({ quantity: 3, handedOver: 2 }, { handedOverAt: null })).toBe('2 of 3 handed over')
    expect(itemHandedOverLabel({ quantity: 2, handedOver: 2 }, { handedOverAt: null })).toBe('Handed over')
    expect(itemHandedOverLabel({ quantity: 1, handedOver: 1 }, { handedOverAt: '2026-11-28T19:40:00Z' })).toBe('Handed over Nov 28')
    expect(itemHandedOverLabel({ quantity: 1, handedOver: 0 }, { handedOverAt: null })).toBeNull()
    // An answer from before slice 3 has no count.
    expect(itemHandedOverLabel({ quantity: 1 }, { handedOverAt: null })).toBeNull()
  })
})

// ─── Slice 6: lines for children, combinations, the new problems ─────

describe('lines for children', () => {
  it('still reads a cart saved before slice 6, and reads who a line is for', () => {
    expect(parseCart('[{"variantId":"a","quantity":2}]')).toEqual([{ variantId: 'a', quantity: 2 }])
    expect(normalizeCart([
      { variantId: 'a', quantity: 1, studentId: 's-noor' },
      { variantId: 'a', quantity: 1, studentId: 's-zayd' },
      { variantId: 'a', quantity: 2, studentId: 's-noor' },
      { variantId: 'b', quantity: 1, studentId: null },
      { variantId: 'c', quantity: 1, studentId: 'not an id!' },
    ])).toEqual([
      { variantId: 'a', quantity: 3, studentId: 's-noor' },
      { variantId: 'a', quantity: 1, studentId: 's-zayd' },
      { variantId: 'b', quantity: 1, studentId: null },
      { variantId: 'c', quantity: 1 },
    ])
  })

  it('keeps the same size for two children as two lines, counting both against the size', () => {
    let cart: CartItem[] = addItem([], 'ym', 1, 2, 's-noor')
    cart = addItem(cart, 'b', 1)
    cart = addItem(cart, 'ym', 5, 2, 's-zayd')
    // The new line goes beside the size's other line; the size's limit counts both.
    expect(cart).toEqual([{ variantId: 'ym', quantity: 1, studentId: 's-noor' }, { variantId: 'ym', quantity: 1, studentId: 's-zayd' }, { variantId: 'b', quantity: 1 }])
    expect(quantityOf(cart, 'ym')).toBe(2)
    expect(addItem(cart, 'ym', 1, 2)).toEqual(cart)
    expect(roomFor({ variantId: 'ym', maxQuantity: 2 }, cart)).toBe(0)
    expect(cartSignature(cart)).toBe('ym@s-noor:1|ym@s-zayd:1|b:1')
    expect(lineKey('ym', null)).toBe(lineKey('ym'))
    expect(itemKey(cart[0])).toBe('ym|s-noor')
    expect(quoteItems(cart)).toEqual([{ variantId: 'ym', quantity: 1, studentId: 's-noor' }, { variantId: 'ym', quantity: 1, studentId: 's-zayd' }, { variantId: 'b', quantity: 1 }])
    expect(setLineQuantity(cart, 'ym|s-zayd', 0)).toEqual([cart[0], cart[2]])
    expect(removeCartLine(cart, 'ym|s-noor')).toEqual([cart[1], cart[2]])
    expect(setItemQuantity(cart, 'ym', 2, 's-noor')[0].quantity).toBe(2)
    expect(removeItem(cart, 'ym')).toEqual([cart[2]])
  })

  it('more of a line for someone else makes it not chosen again', () => {
    const cart = addItem([{ variantId: 'a', quantity: 1, studentId: null }], 'a', 1)
    expect(cart).toEqual([{ variantId: 'a', quantity: 2 }])
    expect(cartIsFull(Array.from({ length: CART_MAX_LINES }, (_, i) => ({ variantId: `v${i}`, quantity: 1 })), 'v1', 's-noor')).toBe(true)
  })

  it('sends only what the viewer can: a guest names no child, a parent only theirs, one child gets everything', () => {
    const cart: CartItem[] = [{ variantId: 'a', quantity: 1, studentId: 's-noor' }, { variantId: 'a', quantity: 1 }, { variantId: 'b', quantity: 2, studentId: 'someone-elses' }]
    expect(cartForViewer(cart, { signedIn: false, children: [] })).toEqual([{ variantId: 'a', quantity: 2 }, { variantId: 'b', quantity: 2 }])
    expect(cartForViewer(cart, { signedIn: true, children: [{ studentId: 's-noor', name: 'Noor', grade: '5' }] })).toEqual([
      { variantId: 'a', quantity: 2, studentId: 's-noor' },
      { variantId: 'b', quantity: 2, studentId: 's-noor' },
    ])
    const kids = { signedIn: true, children: [{ studentId: 's-noor', name: 'Noor', grade: '5' }, { studentId: 's-zayd', name: 'Zayd', grade: '2' }] }
    expect(cartForViewer(cart, kids)).toEqual([{ variantId: 'a', quantity: 1, studentId: 's-noor' }, { variantId: 'a', quantity: 1 }, { variantId: 'b', quantity: 2 }])
    // Nothing to change: the very same array.
    const clean: CartItem[] = [{ variantId: 'a', quantity: 1, studentId: 's-noor' }]
    expect(cartForViewer(clean, kids)).toBe(clean)
    expect(cartForViewer(clean, null)).toEqual(clean)
  })

  it('gives a whole size to one child, or everything ("Everything for Noor")', () => {
    const cart: CartItem[] = [{ variantId: 'a', quantity: 1, studentId: 's-noor' }, { variantId: 'b', quantity: 1 }, { variantId: 'a', quantity: 2, studentId: 's-zayd' }]
    expect(assignChild(cart, 'a', 's-zayd')).toEqual([{ variantId: 'a', quantity: 3, studentId: 's-zayd' }, { variantId: 'b', quantity: 1 }])
    expect(assignChild(cart, 'b', null)).toEqual([cart[0], { variantId: 'b', quantity: 1, studentId: null }, cart[2]])
    expect(assignEveryone(cart, 's-noor')).toEqual([{ variantId: 'a', quantity: 3, studentId: 's-noor' }, { variantId: 'b', quantity: 1, studentId: 's-noor' }])
  })

  it('splits a size between children: "2 polos: 1 for Noor, 1 for Zayd"', () => {
    // One polo in the cart, not said who for. Tap + on Noor, then + on Zayd.
    let cart: CartItem[] = [{ variantId: 'polo', quantity: 1 }]
    expect(childSplit(cart, 'polo')).toEqual({ total: 1, byChild: {}, someoneElse: 0, unassigned: 1 })
    cart = setChildQuantity(cart, 'polo', 's-noor', 1, 5)
    expect(cart).toEqual([{ variantId: 'polo', quantity: 1, studentId: 's-noor' }])
    cart = setChildQuantity(cart, 'polo', 's-zayd', 1, 5)
    expect(cart).toEqual([{ variantId: 'polo', quantity: 1, studentId: 's-noor' }, { variantId: 'polo', quantity: 1, studentId: 's-zayd' }])
    expect(childSplit(cart, 'polo')).toEqual({ total: 2, byChild: { 's-noor': 1, 's-zayd': 1 }, someoneElse: 0, unassigned: 0 })
    // Never past the most for the size, across its lines.
    expect(setChildQuantity(cart, 'polo', 's-zayd', 9, 3)).toEqual([cart[0], { variantId: 'polo', quantity: 2, studentId: 's-zayd' }])
    // Fewer takes that child's away.
    expect(setChildQuantity(cart, 'polo', 's-noor', 0, 5)).toEqual([cart[1]])
    // Someone else's line.
    expect(setChildQuantity(cart, 'polo', null, 1, 5)).toEqual([...cart, { variantId: 'polo', quantity: 1, studentId: null }])
  })

  it('a child’s + takes from what’s still to choose before adding more', () => {
    const cart: CartItem[] = [{ variantId: 'polo', quantity: 3 }]
    const next = setChildQuantity(cart, 'polo', 's-noor', 2, 10)
    expect(next).toEqual([{ variantId: 'polo', quantity: 1 }, { variantId: 'polo', quantity: 2, studentId: 's-noor' }])
    expect(unassignedSizes(next)).toEqual(['polo'])
    expect(unassignedSizes(setChildQuantity(next, 'polo', 's-zayd', 1, 10))).toEqual([])
  })

  it('moves a line to another child, adding to theirs', () => {
    const cart: CartItem[] = [{ variantId: 'a', quantity: 1, studentId: 's-noor' }, { variantId: 'a', quantity: 2, studentId: 's-zayd' }]
    expect(moveLine(cart, 'a|s-noor', 's-zayd')).toEqual([{ variantId: 'a', quantity: 3, studentId: 's-zayd' }])
    expect(moveLine(cart, 'a|s-noor', 's-sami')).toEqual([{ variantId: 'a', quantity: 1, studentId: 's-sami' }, cart[1]])
    expect(moveLine(cart, 'missing|', 's-zayd')).toEqual(cart)
  })
})

describe('the new problems and their fixes', () => {
  const kids = [{ studentId: 's-noor', name: 'Noor', grade: '5' }, { studentId: 's-zayd', name: 'Zayd', grade: '2' }]
  const gradeLimited = { grades: ['1', '2', '3'], limitLine: 'For Grades 1 to 3 · 1 per student' }
  const wrongGrade = line({ studentId: 's-noor', studentName: 'Noor', problem: { code: 'NOT_FOR_GRADE', message: 'This is for Grades 1 to 3. Noor is in Grade 5.' } })

  it('for the wrong grade: the child it is for instead, or remove', () => {
    expect(lineFixes(wrongGrade, { children: kids, product: gradeLimited })).toEqual([
      { kind: 'child', studentId: 's-zayd', label: 'For Zayd instead' },
      { kind: 'remove', label: 'Remove' },
    ])
    expect(lineFixes(wrongGrade, { children: [kids[0]], product: gradeLimited })).toEqual([{ kind: 'remove', label: 'Remove' }])
    const cart: CartItem[] = [{ variantId: 'ys', quantity: 1, studentId: 's-noor' }]
    expect(applyFix(cart, wrongGrade, { kind: 'child', studentId: 's-zayd', label: '' })).toEqual([{ variantId: 'ys', quantity: 1, studentId: 's-zayd' }])
    expect(applyFix(cart, wrongGrade, { kind: 'remove', label: '' })).toEqual([])
  })

  it('for a limit reached: lower to what is left ("Only 1 more for Noor."), else another child for a per-student limit, else remove', () => {
    const partLeft = line({ studentId: 's-zayd', quantity: 2, problem: { code: 'LIMIT_REACHED', message: 'Only 1 more for Zayd.', availableQuantity: 1 } })
    expect(lineFixes(partLeft, { children: kids, product: gradeLimited })).toEqual([{ kind: 'lower', quantity: 1, label: 'Change to 1' }])
    expect(applyFix([{ variantId: 'ys', quantity: 2, studentId: 's-zayd' }], partLeft, { kind: 'lower', quantity: 1, label: '' })).toEqual([{ variantId: 'ys', quantity: 1, studentId: 's-zayd' }])
    const reached = line({ studentId: 's-noor', problem: { code: 'LIMIT_REACHED', message: 'You can order 1 per student. Noor already has one.' } })
    expect(lineFixes(reached, { children: kids, product: { grades: [], limitLine: '1 per student' } })).toEqual([
      { kind: 'child', studentId: 's-zayd', label: 'For Zayd instead' },
      { kind: 'remove', label: 'Remove' },
    ])
    const family = line({ problem: { code: 'LIMIT_REACHED', message: 'Your family can order 2 of these. You already have 2.' } })
    expect(lineFixes(family, { children: kids, product: { grades: [], limitLine: '2 per family' } })).toEqual([{ kind: 'remove', label: 'Remove' }])
  })

  it('for no child said: each child it is for', () => {
    const choose = line({ studentId: null, problem: { code: 'CHOOSE_CHILD', message: 'Say who this is for.' } })
    expect(lineFixes(choose, { children: kids, product: gradeLimited }).map((f) => f.label)).toEqual(['For Zayd', 'Remove'])
    expect(lineFixes(choose, { children: kids, product: { grades: [], limitLine: '1 per student' } }).map((f) => f.label)).toEqual(['For Noor', 'For Zayd', 'Remove'])
    expect(applyFix([{ variantId: 'ys', quantity: 1 }], choose, { kind: 'child', studentId: 's-noor', label: '' })).toEqual([{ variantId: 'ys', quantity: 1, studentId: 's-noor' }])
    expect(lineFixes(line())).toEqual([])
  })

  it('the cart leaves "Say who this is for" to checkout, counting the line in the totals', () => {
    const quote: ShopQuote = {
      lines: [
        line({ variantId: 'ys', quantity: 1, amountCents: 2400, problem: { code: 'CHOOSE_CHILD', message: 'Say who this is for.' } }),
        line({ variantId: 'v1', productId: 'p1', name: 'Agenda', sizeLabel: null, unitPriceCents: 1200, amountCents: 1200 }),
      ],
      subtotalCents: 1200, taxCents: 0, taxSummary: [], totalCents: 1200, canOrder: false,
    }
    const shown = withoutChooseChild(quote, shop())
    expect(shown.lines.map((l) => l.problem)).toEqual([null, null])
    expect(shown.subtotalCents).toBe(3600)
    expect(shown.taxCents).toBe(312)
    expect(shown.canOrder).toBe(true)
    // Another problem still stops checkout.
    const both = { ...quote, lines: [...quote.lines, line({ variantId: 'yl', problem: { code: 'SOLD_OUT', message: 'Sold out.' } })] }
    expect(withoutChooseChild(both, shop()).canOrder).toBe(false)
    const plain = { ...quote, lines: [quote.lines[1]] }
    expect(withoutChooseChild(plain, shop())).toBe(plain)
  })

  it('estimates each child’s line, naming the child, and keeps a line’s problem by its child', () => {
    const parent = shop({ viewer: { signedIn: true, name: 'Layla', email: 'l@x.ca', children: kids } })
    const last: ShopQuote = {
      lines: [line({ variantId: 'ys', studentId: 's-noor', quantity: 1, problem: { code: 'LIMIT_REACHED', message: 'You can order 1 per student. Noor already has one.' } })],
      subtotalCents: 0, taxCents: 0, taxSummary: [], totalCents: 0, canOrder: false,
    }
    const est = estimateQuote([{ variantId: 'ys', quantity: 1, studentId: 's-noor' }, { variantId: 'ys', quantity: 1, studentId: 's-zayd' }], parent, last)
    expect(est.lines.map((l) => [l.studentId, l.studentName, l.problem?.code ?? null])).toEqual([['s-noor', 'Noor', 'LIMIT_REACHED'], ['s-zayd', 'Zayd', null]])
    expect(est.lines.map(quoteLineKey)).toEqual(['ys|s-noor', 'ys|s-zayd'])
    // Each line's most is its own, beside the size's other lines (as the server says it): 10 for the size, 1 in the other line.
    expect(est.lines.map((l) => l.maxQuantity)).toEqual([9, 9])
    expect(cartLineDetail({ ...est.lines[1], quantity: 2 })).toBe('Youth S · for Zayd · $24.00 each')
  })
})

describe('products with options on the shop’s pages', () => {
  const tee = product({
    productId: 'tee',
    hasSizes: true,
    options: [{ name: 'Size', values: ['S', 'M', 'L'] }, { name: 'Colour', values: ['Navy', 'White'] }],
    variants: [
      variant({ variantId: 'sn', label: 'S / Navy', optionValues: ['S', 'Navy'], stock: 'low', left: 1 }),
      variant({ variantId: 'mw', label: 'M / White', optionValues: ['M', 'White'], stock: 'low', left: 2 }),
      variant({ variantId: 'ln', label: 'L / Navy', optionValues: ['L', 'Navy'], stock: 'out', maxQuantity: 0 }),
    ],
  })

  it('says what the product comes in, and which choices are almost gone', () => {
    expect(cardSubtitle(tee)).toBe('3 sizes · 2 colours')
    expect(productBadge(tee)?.label).toBe('Some choices almost gone')
    const colours = product({ hasSizes: true, options: [{ name: 'Colour', values: ['Navy', 'Red'] }], variants: [variant({ variantId: 'a', label: 'Navy', stock: 'low', left: 1 }), variant({ variantId: 'b', label: 'Red', stock: 'low', left: 2 })] })
    expect(cardSubtitle(colours)).toBe('Navy to Red')
    expect(productBadge(colours)?.label).toBe('Some colours almost gone')
  })

  it('knows a combination that can go in the cart', () => {
    expect(canOrderVariant(tee.variants[0])).toBe(true)
    expect(canOrderVariant(tee.variants[2])).toBe(false)
  })
})

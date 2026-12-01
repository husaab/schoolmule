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
    fulfilment: 'pickup', method: 'card', childFor: {}, ...over,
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
    const oneChild = shop({ viewer: { signedIn: true, name: 'A', email: 'a@b.ca', children: [{ studentId: 's1', name: 'Noor', grade: '5' }] } })
    expect(newCheckoutDraft(oneChild, [{ variantId: 'ys', quantity: 1 }]).childFor).toEqual({ ys: 's1' })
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
    // A signed-in parent names no student, but says who each item is for.
    const forKids = checkoutProblems(filled({ studentName: '', childFor: { ys: 's-noor', al: null } }), { guest: false, childLines: ['ys', 'al', 'v1'] })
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
    const mine = placeOrderBody(filled({ method: 'office', childFor: { ys: 's-noor', v1: null } }), items, { clientKey: 'k', guest: false, expectedTotalCents: 100 })
    expect(mine.items).toEqual([{ variantId: 'ys', quantity: 2, studentId: 's-noor' }, { variantId: 'v1', quantity: 1 }])
    expect(mine.student).toBeUndefined()
    expect(mine.ui).toBeUndefined()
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

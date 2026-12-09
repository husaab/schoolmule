import { describe, expect, it } from 'vitest'
import type { DiscountCode, PublicProduct, PublicShop, PublicVariant, QuoteLine, ShopProduct, ShopQuote, ShopSettings } from '@/services/types/shop'
import {
  AMOUNT_PROBLEM,
  CODE_FORMAT_PROBLEM,
  CODE_NAME_PROBLEM,
  DATES_ORDER_PROBLEM,
  FAMILIES_ONLY,
  FAMILIES_SWITCH,
  PERCENT_PROBLEM,
  PRODUCTS_PROBLEM,
  STAFF_PRICE_LABEL,
  USES_PROBLEM,
  canDeleteCode,
  cardPrice,
  closeLimit,
  codeDraftFrom,
  codeErrorPlace,
  codeExists,
  codeInput,
  codeLimitsLine,
  codePatch,
  codeProblems,
  codeShown,
  codeStateChip,
  codeStorageKey,
  codeSummary,
  codeToSend,
  createCodeStore,
  discountTotalsOf,
  discountView,
  discountsPending,
  discountsTitle,
  draftSummary,
  estimateShown,
  familiesNote,
  isStaffViewer,
  lineOff,
  lineOffText,
  minusCents,
  newCodeDraft,
  normalizeCode,
  openLimit,
  ordersAsStaff,
  paidUnitPrice,
  parseStoredCode,
  priceShown,
  reasonsFromLines,
  showReasons,
  siblingLine,
  siblingPossible,
  staffPriceLabel,
  staffUnitPrice,
  toggleCodeProduct,
  usesLabel,
} from './shopDiscounts'
import { estimateQuote, newCheckoutDraft, placeOrderBody, placeOrderLabel, productBadge, quoteLineKey, withoutChooseChild, type CartStorage } from './shopCart'
import {
  STAFF_PRICE_NOT_LOWER,
  STAFF_PRICE_PROBLEM,
  SIBLING_PROBLEM,
  detailsDirty,
  detailsDraftFrom,
  detailsPatch,
  detailsProblems,
  errorPlace,
  settingsDirty,
  settingsDraftFrom,
  settingsErrorPlace,
  settingsPatch,
  settingsProblems,
} from './shop'
import { optionsDraftFrom, optionsPayload, optionsProblems, updateCombo } from './shopOptions'
import { counterOrderBody, counterProducts, estimateCounterQuote, newCounterDraft } from './shopCounter'

// ─── Fixtures ────────────────────────────────────────────────────────

const variant = (over: Partial<PublicVariant> = {}): PublicVariant => ({
  variantId: 'v1', label: 'One size', priceCents: 2400, stock: 'in', left: null, maxQuantity: 5, ...over,
})

const product = (over: Partial<PublicProduct> = {}): PublicProduct => ({
  productId: 'polo',
  name: 'Polo shirt, navy',
  description: null,
  categoryId: null,
  images: [],
  hasSizes: true,
  variants: [variant({ variantId: 'ys', label: 'Youth S' }), variant({ variantId: 'al', label: 'Adult L', priceCents: 2700 })],
  priceRange: { minCents: 2400, maxCents: 2700 },
  tax: { name: 'HST', rateMilli: 13000 },
  maxPerOrder: 5,
  orderBy: null,
  availabilityNote: null,
  blocked: null,
  ...over,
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
  products: [product()],
  ...over,
})

const staffViewer = { signedIn: false, name: 'Sara Ahmed', email: 'sara@maple.ca', children: [], staff: true }

const line = (over: Partial<QuoteLine> = {}): QuoteLine => ({
  variantId: 'ys', productId: 'polo', name: 'Polo shirt, navy', sizeLabel: 'Youth S', thumbUrl: null,
  unitPriceCents: 2400, quantity: 1, amountCents: 2400, maxQuantity: 5, problem: null, ...over,
})

const quote = (lines: QuoteLine[], over: Partial<ShopQuote> = {}): ShopQuote => ({
  lines, subtotalCents: 0, taxCents: 0, taxSummary: [], totalCents: 0, canOrder: true, ...over,
})

const memory = (): CartStorage & { data: Record<string, string> } => {
  const data: Record<string, string> = {}
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v }, removeItem: (k) => { delete data[k] } }
}

const code = (over: Partial<DiscountCode> = {}): DiscountCode => ({
  codeId: 'c1', code: 'WELCOME10', kind: 'percent', percent: 10, amountCents: null, productIds: [], startsOn: null, endsOn: null,
  minSubtotalCents: null, maxUses: null, oncePerFamily: false, active: true, note: null, uses: 0, state: 'on',
  summary: '10% off everything', products: [], createdAt: '2026-12-01T12:00:00Z', ...over,
})

const NOW = new Date('2026-12-09T12:00:00Z')

// ─── Who is looking ──────────────────────────────────────────────────

describe('who is looking', () => {
  it('knows a staff viewer, and whether they order as staff or as a parent', () => {
    expect(isStaffViewer(staffViewer)).toBe(true)
    expect(isStaffViewer({ staff: false })).toBe(false)
    // An answer from before slice 8 has no `staff`: nobody is.
    expect(isStaffViewer({})).toBe(false)
    expect(isStaffViewer(null)).toBe(false)
    expect(ordersAsStaff(staffViewer)).toBe(true)
    // In the parent view (signed in, children listed) they order as a parent, still at staff prices.
    expect(ordersAsStaff({ ...staffViewer, signedIn: true, children: [{ studentId: 's1', name: 'Noor', grade: '5' }] })).toBe(false)
    expect(ordersAsStaff({ signedIn: true, children: [{ studentId: 's1', name: 'Noor', grade: '5' }] })).toBe(false)
  })

  it('says which sentence a product that needs a child shows', () => {
    expect(familiesNote({ canSwitchToParent: true })).toBe(FAMILIES_SWITCH)
    expect(familiesNote({ canSwitchToParent: false })).toBe(FAMILIES_ONLY)
    expect(familiesNote({})).toBe('For families')
    expect(productBadge({ ...product(), blocked: 'families' })).toEqual({ label: 'For families', tone: 'muted' })
  })

  it('fills a staff member’s name and email in at checkout', () => {
    expect(newCheckoutDraft(shop({ viewer: staffViewer }))).toMatchObject({ name: 'Sara Ahmed', email: 'sara@maple.ca' })
    expect(newCheckoutDraft(shop()).name).toBe('')
  })
})

// ─── Staff prices ────────────────────────────────────────────────────

describe('the staff price shown', () => {
  it('is a variant’s staff price only when lower than its price', () => {
    expect(staffUnitPrice({ priceCents: 2400, staffPriceCents: 2000 })).toBe(2000)
    expect(staffUnitPrice({ priceCents: 2400, staffPriceCents: 2400 })).toBeNull()
    expect(staffUnitPrice({ priceCents: 2400, staffPriceCents: null })).toBeNull()
    expect(staffUnitPrice({ priceCents: 2400 })).toBeNull()
    expect(paidUnitPrice({ priceCents: 2400, staffPriceCents: 2000 })).toBe(2000)
    expect(paidUnitPrice({ priceCents: 2400 })).toBe(2400)
  })

  it('shows "Staff price $20.00" with the ordinary price to cross out', () => {
    expect(staffPriceLabel({ minCents: 2000, maxCents: 2000 })).toBe('Staff price $20.00')
    expect(staffPriceLabel({ minCents: 1800, maxCents: 2200 })).toBe('Staff price from $18.00')
    expect(priceShown([{ priceCents: 2400, staffPriceCents: 2000 }])).toEqual({ label: 'Staff price $20.00', was: '$24.00', staff: true })
    // Choices still open: the range, and the cheapest ordinary price crossed out.
    expect(priceShown([{ priceCents: 2400, staffPriceCents: 2000 }, { priceCents: 2700, staffPriceCents: 2200 }])).toEqual({ label: 'Staff price from $20.00', was: '$24.00', staff: true })
    // One without a staff price counts at its ordinary price.
    expect(priceShown([{ priceCents: 2400, staffPriceCents: 2000 }, { priceCents: 2700 }])).toEqual({ label: 'Staff price from $20.00', was: '$24.00', staff: true })
    expect(priceShown([{ priceCents: 2400 }, { priceCents: 2700 }])).toEqual({ label: 'From $24.00', was: null, staff: false })
    expect(priceShown([])).toBeNull()
  })

  it('shows a card’s price from the server’s staff range, else the ordinary range', () => {
    expect(cardPrice(product({ staffPriceRange: { minCents: 2000, maxCents: 2200 } }))).toEqual({ label: 'Staff price from $20.00', was: '$24.00', staff: true })
    expect(cardPrice(product({ priceRange: { minCents: 2400, maxCents: 2400 }, staffPriceRange: { minCents: 2000, maxCents: 2000 } }))).toEqual({ label: 'Staff price $20.00', was: '$24.00', staff: true })
    // Null: no staff price on this product. Absent (everyone but staff): the ordinary price.
    expect(cardPrice(product({ staffPriceRange: null }))).toEqual({ label: 'From $24.00', was: null, staff: false })
    expect(cardPrice(product())).toEqual({ label: 'From $24.00', was: null, staff: false })
  })

  it('estimates a staff viewer’s cart at the staff price, with what came off each line', () => {
    const staffShop = shop({ viewer: staffViewer, products: [product({ variants: [variant({ variantId: 'ys', label: 'Youth S', staffPriceCents: 2000 }), variant({ variantId: 'al', label: 'Adult L', priceCents: 2700 })] })] })
    const est = estimateQuote([{ variantId: 'ys', quantity: 2 }, { variantId: 'al', quantity: 1 }], staffShop)
    // 2 × $20.00 = $40.00 (list 2 × $24.00 = $48.00, $8.00 off); Adult L has no staff price: $27.00.
    expect(est.lines.map((l) => [l.amountCents, l.listAmountCents ?? null, l.discountCents ?? 0, l.discountLabel ?? null])).toEqual([
      [4000, 4800, 800, 'Staff price'],
      [2700, null, 0, null],
    ])
    // Subtotal $67.00 after; HST on what is paid: 13% of $40.00 = $5.20, of $27.00 = $3.51.
    expect(est.subtotalCents).toBe(6700)
    expect(est.taxCents).toBe(520 + 351)
    expect(est.totalCents).toBe(6700 + 871)
    expect(est.listSubtotalCents).toBe(4800 + 2700)
    expect(est.discountCents).toBe(800)
    expect(est.discounts).toEqual([{ label: 'Staff price', cents: 800 }])
  })

  it('never uses a staff price for anyone else (it is only sent to staff, and only staff may use it)', () => {
    const leaked = shop({ products: [product({ variants: [variant({ variantId: 'ys', label: 'Youth S', staffPriceCents: 2000 })] })] })
    const est = estimateQuote([{ variantId: 'ys', quantity: 1 }], leaked)
    expect(est.lines[0].amountCents).toBe(2400)
    expect(est.discountCents).toBeUndefined()
  })
})

// ─── The sibling price ───────────────────────────────────────────────

describe('the sibling price', () => {
  it('says it in one line, for two children or more', () => {
    expect(siblingLine(10)).toBe('10% off for your second child, when you order for your children together.')
    expect(siblingLine(15, 3)).toBe('15% off for each child after your first, when you order for your children together.')
    expect(siblingLine(null)).toBeNull()
    expect(siblingLine(undefined)).toBeNull()
    expect(siblingLine(0)).toBeNull()
  })

  it('could apply only when the shop sent a percent and the lines name two children', () => {
    const s = { siblingPercent: 10 }
    expect(siblingPossible(s, [{ studentId: 'a' }, { studentId: 'b' }])).toBe(true)
    expect(siblingPossible(s, [{ studentId: 'a' }, { studentId: 'a' }, { studentId: null }])).toBe(false)
    expect(siblingPossible({ siblingPercent: null }, [{ studentId: 'a' }, { studentId: 'b' }])).toBe(false)
    expect(siblingPossible({}, [{ studentId: 'a' }, { studentId: 'b' }])).toBe(false)
    expect(siblingPossible(null, [])).toBe(false)
  })
})

// ─── What came off ───────────────────────────────────────────────────

describe('what came off a line, and the totals', () => {
  it('reads a line: the price before, what came off, and why', () => {
    expect(lineOff({ amountCents: 4320, listAmountCents: 4800, discountCents: 480, discountLabel: 'Sibling 10%' })).toEqual({ listCents: 4800, offCents: 480, label: 'Sibling 10%' })
    expect(lineOff({ amountCents: 2400, listAmountCents: null })).toBeNull()
    expect(lineOff({ amountCents: 2400, listAmountCents: 2400 })).toBeNull()
    expect(lineOff({ amountCents: 2400 })).toBeNull()
    expect(lineOffText({ listCents: 4800, offCents: 480, label: 'Sibling 10%' })).toBe('Sibling 10% · −$4.80')
    expect(lineOffText({ listCents: 4800, offCents: 480, label: null })).toBe('−$4.80')
    expect(minusCents(1000)).toBe('−$10.00')
  })

  it('adds the lines up by reason, largest first', () => {
    const lines = [
      { amountCents: 4000, listAmountCents: 4800, discountLabel: 'Staff price' },
      { amountCents: 2160, listAmountCents: 2400, discountLabel: 'Sibling 10%' },
      { amountCents: 1080, listAmountCents: 1200, discountLabel: 'Sibling 10%' },
      { amountCents: 900 },
    ]
    // Staff $8.00; sibling $2.40 + $1.20 = $3.60.
    expect(reasonsFromLines(lines)).toEqual([{ label: 'Staff price', cents: 800 }, { label: 'Sibling 10%', cents: 360 }])
    expect(discountTotalsOf(lines)).toEqual({
      listSubtotalCents: 4800 + 2400 + 1200 + 900,
      discountCents: 800 + 360,
      discounts: [{ label: 'Staff price', cents: 800 }, { label: 'Sibling 10%', cents: 360 }],
    })
    expect(discountTotalsOf([{ amountCents: 900 }])).toBeNull()
  })

  it('makes the Discounts line from a quote, an order or a payment', () => {
    // A quote: the server's list subtotal and reasons.
    const q = discountView({ subtotalCents: 8500, listSubtotalCents: 10000, discountCents: 1500, discounts: [{ label: 'WELCOME10', cents: 1000 }, { label: 'Sibling 10%', cents: 500 }] })
    expect(q).toEqual({ itemsCents: 10000, discountCents: 1500, reasons: [{ label: 'WELCOME10', cents: 1000 }, { label: 'Sibling 10%', cents: 500 }] })
    expect(showReasons(q!)).toBe(true)
    expect(discountsTitle(q!)).toBe('Discounts')
    // An order: only the total off; the items are the subtotal plus it.
    const o = discountView({ subtotalCents: 4320, discountCents: 480 })
    expect(o).toEqual({ itemsCents: 4800, discountCents: 480, reasons: [] })
    // One reason: beside the word, not a row of its own.
    const one = discountView({ subtotalCents: 4000, discountCents: 800, discounts: [{ label: 'Staff price', cents: 800 }] })
    expect(showReasons(one!)).toBe(false)
    expect(discountsTitle(one!)).toBe('Discounts · Staff price')
    // Nothing came off (or an older answer): the totals look as they always did.
    expect(discountView({ subtotalCents: 4800 })).toBeNull()
    expect(discountView({ subtotalCents: 4800, discountCents: 0, discounts: [] })).toBeNull()
  })
})

// ─── The estimate shown before a quote answers ───────────────────────

describe('the estimate shown before a quote answers', () => {
  const discounted = line({ variantId: 'al', sizeLabel: 'Adult L', studentId: 's-zayd', unitPriceCents: 2700, amountCents: 2430, listAmountCents: 2700, discountCents: 270, discountLabel: 'Sibling 10%' })
  const last = quote([line({ studentId: 's-noor' }), discounted], { discountCents: 270, discounts: [{ label: 'Sibling 10%', cents: 270 }] })

  it('keeps what came off a line nobody touched, so it doesn’t blink back to full price', () => {
    const est = estimateQuote([{ variantId: 'ys', quantity: 2, studentId: 's-noor' }, { variantId: 'al', quantity: 1, studentId: 's-zayd' }], shop())
    const shown = estimateShown(est, last, quoteLineKey)
    expect(shown.lines[0]).toMatchObject({ amountCents: 4800 })
    expect(shown.lines[1]).toMatchObject({ amountCents: 2430, listAmountCents: 2700, discountCents: 270, discountLabel: 'Sibling 10%' })
  })

  it('shows a changed line at its catalogue price until the server says otherwise', () => {
    const est = estimateQuote([{ variantId: 'al', quantity: 2, studentId: 's-zayd' }], shop())
    const shown = estimateShown(est, last, quoteLineKey)
    expect(shown.lines[0]).toMatchObject({ amountCents: 5400 })
    expect(shown.lines[0].discountLabel).toBeUndefined()
    // Nothing to keep: the very same estimate.
    expect(estimateShown(est, null, quoteLineKey)).toBe(est)
  })

  it('waits for the server whenever a code or the sibling percent could change the total', () => {
    expect(discountsPending({ code: 'WELCOME10' })).toBe(true)
    expect(discountsPending({ sibling: true })).toBe(true)
    expect(discountsPending({ last })).toBe(true)
    // A staff price alone is the server's own number: the estimate may show it.
    expect(discountsPending({ last: quote([line({ amountCents: 2000, listAmountCents: 2400, discountLabel: STAFF_PRICE_LABEL })], { discounts: [{ label: 'Staff price', cents: 400 }] }) })).toBe(false)
    expect(discountsPending({ last: quote([line()]) })).toBe(false)
    expect(discountsPending({})).toBe(false)
  })

  it('keeps the server’s reasons and its code when the cart leaves “who it’s for” to checkout', () => {
    const waiting = line({ variantId: 'al', sizeLabel: 'Adult L', unitPriceCents: 2700, amountCents: 2200, listAmountCents: 2700, discountLabel: 'Staff price', problem: { code: 'CHOOSE_CHILD', message: 'Say who this is for.' } })
    const server = quote([line({ amountCents: 2160, listAmountCents: 2400, discountLabel: 'WELCOME10' }), waiting], {
      subtotalCents: 2160, listSubtotalCents: 2400, discountCents: 240, discounts: [{ label: 'WELCOME10', cents: 240 }],
      code: { code: 'WELCOME10', applied: true, cents: 240, message: null },
    })
    const shown = withoutChooseChild(server, shop())
    expect(shown.subtotalCents).toBe(2160 + 2200)
    // The waiting line's staff price joins the server's reasons: $2.40 and $5.00.
    expect(shown.discounts).toEqual([{ label: 'Staff price', cents: 500 }, { label: 'WELCOME10', cents: 240 }])
    expect(shown.discountCents).toBe(740)
    expect(shown.listSubtotalCents).toBe(2400 + 2700)
    expect(shown.code).toEqual({ code: 'WELCOME10', applied: true, cents: 240, message: null })
  })

  it('leaves the button’s amount off until the total is known', () => {
    expect(placeOrderLabel('card', 8600)).toBe('Place order and pay $86.00')
    expect(placeOrderLabel('card', null)).toBe('Place order')
  })
})

// ─── The code a family types ─────────────────────────────────────────

describe('the code kept with the cart', () => {
  it('reads what was typed in capitals, without spaces', () => {
    expect(normalizeCode(' welcome 10 ')).toBe('WELCOME10')
    expect(normalizeCode(null)).toBe('')
    expect(parseStoredCode('fall-25')).toBe('FALL-25')
    expect(parseStoredCode('<script>')).toBeNull()
    expect(parseStoredCode('')).toBeNull()
    expect(codeStorageKey(' Maple-Grove ')).toBe('sm.shopCode:maple-grove')
  })

  it('keeps one code per school until it is removed, in memory when storage refuses', () => {
    const storage = memory()
    const store = createCodeStore('maple-grove', storage)
    let heard = 0
    const stop = store.subscribe(() => { heard++ })
    expect(store.get()).toBeNull()
    store.set('welcome10')
    expect(store.get()).toBe('WELCOME10')
    expect(storage.data['sm.shopCode:maple-grove']).toBe('WELCOME10')
    // Another page reads it back.
    expect(createCodeStore('maple-grove', storage).get()).toBe('WELCOME10')
    store.set(null)
    expect(store.get()).toBeNull()
    expect(storage.data['sm.shopCode:maple-grove']).toBeUndefined()
    expect(heard).toBe(2)
    stop()
    const refusing: CartStorage = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } }
    const kept = createCodeStore('oak-hill', refusing)
    kept.set('FALL25')
    expect(kept.get()).toBe('FALL25')
    expect(createCodeStore('oak-hill', null).get()).toBe('FALL25')
  })

  it('says whether the server applied it, in the server’s own sentence when it didn’t', () => {
    expect(codeShown(null, null, true)).toEqual({ kind: 'none' })
    expect(codeShown('WELCOME10', null, false)).toEqual({ kind: 'checking', code: 'WELCOME10' })
    // Answered for this cart and code, with nothing about the code: it wasn't used.
    expect(codeShown('WELCOME10', null, true)).toEqual({ kind: 'refused', code: 'WELCOME10', message: 'That code can’t be used on this order.' })
    // An answer about another code is still checking.
    expect(codeShown('WELCOME10', { code: 'FALL25', applied: true, cents: 500, message: null }, true)).toEqual({ kind: 'checking', code: 'WELCOME10' })
    expect(codeShown('WELCOME10', { code: 'WELCOME10', applied: true, cents: 1000, message: null }, true)).toEqual({ kind: 'applied', code: 'WELCOME10', cents: 1000 })
    expect(codeShown('BIG50', { code: 'BIG50', applied: false, cents: 0, message: 'That code needs an order of $50.00 or more.' }, true)).toEqual({
      kind: 'refused', code: 'BIG50', message: 'That code needs an order of $50.00 or more.',
    })
  })

  it('places the order with a code only when the server applied it to this very cart', () => {
    const applied = { code: { code: 'WELCOME10', applied: true, cents: 1000, message: null } }
    expect(codeToSend(applied, true)).toBe('WELCOME10')
    expect(codeToSend(applied, false)).toBeUndefined()
    expect(codeToSend({ code: { code: 'BIG50', applied: false, cents: 0, message: 'That code needs an order of $50.00 or more.' } }, true)).toBeUndefined()
    expect(codeToSend({ code: null }, true)).toBeUndefined()
    const draft = { ...newCheckoutDraft(shop()), name: 'Layla', email: 'layla@example.com', fulfilment: 'pickup' as const, method: 'office' as const, studentName: 'Noor' }
    expect(placeOrderBody(draft, [{ variantId: 'ys', quantity: 1 }], { clientKey: 'k', guest: true, expectedTotalCents: 2160, code: 'WELCOME10' }).code).toBe('WELCOME10')
    expect('code' in placeOrderBody(draft, [{ variantId: 'ys', quantity: 1 }], { clientKey: 'k', guest: true, expectedTotalCents: 2400 })).toBe(false)
  })
})

// ─── Codes on the office's screen ────────────────────────────────────

describe('a code’s words on the office’s screen', () => {
  const names = (id: string) => ({ p1: 'Spirit hoodie' } as Record<string, string>)[id]

  it('summarises it as the server does', () => {
    expect(codeSummary({ kind: 'percent', percent: 10, productIds: [] })).toBe('10% off everything')
    expect(codeSummary({ kind: 'amount', amountCents: 500, productIds: ['p1', 'p2'], minSubtotalCents: 5000 })).toBe('$5.00 off 2 products, on orders of $50.00 or more')
    expect(codeSummary({ kind: 'percent', percent: 25, productIds: ['p1'] }, names)).toBe('25% off Spirit hoodie')
    expect(codeSummary({ kind: 'percent', percent: 25, productIds: ['p9'] }, names)).toBe('25% off 1 product')
  })

  it('names its state as a chip', () => {
    expect(codeStateChip(code(), NOW)).toEqual({ label: 'On', tone: 'good' })
    expect(codeStateChip(code({ state: 'off' }), NOW)).toEqual({ label: 'Turned off', tone: 'muted' })
    expect(codeStateChip(code({ state: 'not_started', startsOn: '2026-12-15' }), NOW)).toEqual({ label: 'Starts Dec 15', tone: 'info' })
    expect(codeStateChip(code({ state: 'ended', endsOn: '2026-12-01' }), NOW)).toEqual({ label: 'Ended Dec 1', tone: 'neutral' })
    expect(codeStateChip(code({ state: 'used_up' }), NOW)).toEqual({ label: 'Used up', tone: 'warn' })
  })

  it('says how often it was used, and its limits in a line', () => {
    expect(usesLabel(0)).toBe('Not used yet')
    expect(usesLabel(1)).toBe('Used on 1 order')
    expect(usesLabel(4)).toBe('Used on 4 orders')
    expect(codeLimitsLine(code({ startsOn: '2026-12-01', endsOn: '2026-12-15', maxUses: 100, uses: 4, oncePerFamily: true }), NOW)).toBe('Dec 1 to Dec 15 · 96 of 100 left · Once per family')
    expect(codeLimitsLine(code({ startsOn: '2026-12-01' }), NOW)).toBe('From Dec 1')
    expect(codeLimitsLine(code({ endsOn: '2026-12-15' }), NOW)).toBe('Until Dec 15')
    expect(codeLimitsLine(code({ startsOn: '2026-12-12', endsOn: '2026-12-12' }), NOW)).toBe('On Dec 12 only')
    expect(codeLimitsLine(code(), NOW)).toBeNull()
    expect(canDeleteCode(code())).toBe(true)
    expect(canDeleteCode(code({ uses: 1 }))).toBe(false)
    // The server's word when it sends one (a card order waiting to be paid counts as a use).
    expect(canDeleteCode(code({ uses: 0, canDelete: false }))).toBe(false)
    expect(canDeleteCode(code({ uses: 0, canDelete: true }))).toBe(true)
  })
})

describe('the New code dialog', () => {
  it('starts short: a percent, for everything, no limits', () => {
    expect(newCodeDraft()).toMatchObject({ kind: 'percent', scope: 'all', limits: [] })
  })

  it('shows each limit the code has, and adds or takes one away', () => {
    const d = codeDraftFrom(code({ kind: 'amount', percent: null, amountCents: 500, productIds: ['p1'], endsOn: '2026-12-31', maxUses: 50, note: 'Fall fair' }))
    expect(d).toMatchObject({ kind: 'amount', amountText: '5.00', scope: 'some', productIds: ['p1'], endsOn: '2026-12-31', maxUsesText: '50', limits: ['dates', 'uses', 'note'] })
    const withFamily = openLimit(d, 'family')
    expect(withFamily.limits).toEqual(['dates', 'uses', 'note', 'family'])
    expect(withFamily.oncePerFamily).toBe(true)
    expect(openLimit(withFamily, 'family')).toBe(withFamily)
    const noDates = closeLimit(withFamily, 'dates')
    expect(noDates).toMatchObject({ startsOn: '', endsOn: '', limits: ['uses', 'note', 'family'] })
    expect(closeLimit(noDates, 'family').oncePerFamily).toBe(false)
    expect(toggleCodeProduct(d, 'p2').productIds).toEqual(['p1', 'p2'])
    expect(toggleCodeProduct(d, 'p1').productIds).toEqual([])
  })

  it('checks it before saving, as the server would', () => {
    const ok = { ...newCodeDraft(), code: 'fall-25', percentText: '25' }
    expect(codeProblems(ok)).toEqual({})
    expect(codeProblems({ ...ok, code: ' ' }).code).toBe(CODE_NAME_PROBLEM)
    expect(codeProblems({ ...ok, code: 'AB' }).code).toBe(CODE_FORMAT_PROBLEM)
    expect(codeProblems({ ...ok, code: 'TEN%OFF' }).code).toBe(CODE_FORMAT_PROBLEM)
    expect(codeProblems({ ...ok, code: 'welcome10' }, [code()]).code).toBe(codeExists('WELCOME10'))
    // Its own name, when editing it, is fine.
    expect(codeProblems({ ...ok, code: 'welcome10' }, [code()], 'c1').code).toBeUndefined()
    expect(codeProblems({ ...ok, percentText: '0' }).amount).toBe(PERCENT_PROBLEM)
    expect(codeProblems({ ...ok, percentText: '101' }).amount).toBe(PERCENT_PROBLEM)
    expect(codeProblems({ ...ok, percentText: '12.5' }).amount).toBe(PERCENT_PROBLEM)
    expect(codeProblems({ ...ok, kind: 'amount', amountText: '0.49' }).amount).toBe(AMOUNT_PROBLEM)
    expect(codeProblems({ ...ok, kind: 'amount', amountText: '0.50' }).amount).toBeUndefined()
    expect(codeProblems({ ...ok, scope: 'some' }).products).toBe(PRODUCTS_PROBLEM)
    expect(codeProblems({ ...ok, limits: ['dates'], startsOn: '2026-12-15', endsOn: '2026-12-01' }).dates).toBe(DATES_ORDER_PROBLEM)
    expect(codeProblems({ ...ok, limits: ['uses'], maxUsesText: '0' }).uses).toBe(USES_PROBLEM)
    // A limit taken away isn't checked.
    expect(codeProblems({ ...ok, maxUsesText: '0' }).uses).toBeUndefined()
  })

  it('sends the whole code when new, and only what changed when edited', () => {
    const d = { ...openLimit(openLimit({ ...newCodeDraft(), code: ' fall-25 ', kind: 'amount' as const, amountText: '5', scope: 'some' as const, productIds: ['p1', 'p2'] }, 'min'), 'family'), minText: '50' }
    expect(codeInput(d)).toEqual({
      code: 'FALL-25', kind: 'amount', percent: null, amountCents: 500, productIds: ['p1', 'p2'], startsOn: null, endsOn: null,
      minSubtotalCents: 5000, maxUses: null, oncePerFamily: true, note: null,
    })
    const saved = code({ maxUses: 100 })
    expect(codePatch(codeDraftFrom(saved), saved)).toEqual({})
    expect(codePatch({ ...codeDraftFrom(saved), maxUsesText: '150' }, saved)).toEqual({ maxUses: 150 })
    // A change of kind sends both amounts.
    expect(codePatch({ ...codeDraftFrom(saved), kind: 'amount', amountText: '5.00' }, saved)).toEqual({ kind: 'amount', percent: null, amountCents: 500 })
    // Taking a limit away sends it cleared.
    expect(codePatch(closeLimit(codeDraftFrom(saved), 'uses'), saved)).toEqual({ maxUses: null })
    // Chosen products in another order are the same.
    const chosen = code({ productIds: ['p1', 'p2'] })
    expect(codePatch({ ...codeDraftFrom(chosen), productIds: ['p2', 'p1'] }, chosen)).toEqual({})
  })

  it('previews the summary as it is typed, once it can be read', () => {
    expect(draftSummary({ ...newCodeDraft(), percentText: '10' })).toBe('10% off everything')
    expect(draftSummary(newCodeDraft())).toBeNull()
    expect(draftSummary({ ...newCodeDraft(), kind: 'amount', amountText: '5', scope: 'some', productIds: ['p1'] }, () => 'Spirit hoodie')).toBe('$5.00 off Spirit hoodie')
    expect(draftSummary({ ...newCodeDraft(), percentText: '10', scope: 'some' })).toBeNull()
  })

  it('puts a refused save’s sentence beside what it is about', () => {
    expect(codeErrorPlace('You already have a code called WELCOME10.', 'CODE_EXISTS')).toBe('code')
    expect(codeErrorPlace('Choose a percent from 1 to 100.')).toBe('amount')
    expect(codeErrorPlace('One of those products isn’t in your shop.')).toBe('products')
    expect(codeErrorPlace('The last day can’t be before the first.')).toBe('dates')
    expect(codeErrorPlace('Use 3 to 20 letters, numbers or hyphens.')).toBe('code')
    expect(codeErrorPlace('Something went wrong.')).toBeNull()
  })
})

// ─── The office's other screens ──────────────────────────────────────

const shopProduct = (over: Partial<ShopProduct> = {}): ShopProduct => ({
  productId: 'polo', name: 'Polo shirt, navy', description: null, categoryId: null, categoryName: null, status: 'active', priceCents: 2400, taxRateId: null, tax: null,
  whoCanOrder: 'shop', hasSizes: true, maxPerOrder: 5, orderBy: null, orderingClosed: false, availabilityNote: null, sortOrder: 0, images: [],
  options: [{ name: 'Size', values: ['Youth S', 'Youth M'] }],
  variants: [
    { variantId: 'ys', label: 'Youth S', optionValues: ['Youth S'], priceCents: null, effectivePriceCents: 2400, stockQty: 5, hidden: false, sortOrder: 0, soldCount: 0 },
    { variantId: 'ym', label: 'Youth M', optionValues: ['Youth M'], priceCents: 2700, effectivePriceCents: 2700, stockQty: null, hidden: false, sortOrder: 1, soldCount: 0 },
  ],
  priceRange: { minCents: 2400, maxCents: 2700 }, soldCount: 0, canDelete: true, saleProblems: [], createdAt: '', updatedAt: '', ...over,
})

describe('the product editor’s staff price and “No discounts on this”', () => {
  it('checks the staff price against the price, and sends only a change', () => {
    const p = shopProduct()
    const d = detailsDraftFrom(p)
    expect(d).toMatchObject({ staffPriceText: '', discountable: true })
    expect(detailsProblems({ ...d, staffPriceText: '20' }).staffPriceText).toBeUndefined()
    expect(detailsProblems({ ...d, staffPriceText: '24' }).staffPriceText).toBe(STAFF_PRICE_NOT_LOWER)
    expect(detailsProblems({ ...d, staffPriceText: '0.10' }).staffPriceText).toBe(STAFF_PRICE_PROBLEM)
    expect(detailsPatch({ ...d, staffPriceText: '20' }, p)).toEqual({ staffPriceCents: 2000 })
    expect(detailsPatch({ ...d, discountable: false }, p)).toEqual({ discountable: false })
    expect(detailsDirty({ ...d, staffPriceText: '20' }, p)).toBe(true)
    const saved = shopProduct({ staffPriceCents: 2000, discountable: false })
    const back = detailsDraftFrom(saved)
    expect(back).toMatchObject({ staffPriceText: '20.00', discountable: false })
    expect(detailsDirty({ ...back, staffPriceText: '20' }, saved)).toBe(false)
    expect(detailsPatch({ ...back, staffPriceText: '' }, saved)).toEqual({ staffPriceCents: null })
    expect(errorPlace('The staff price must be lower than the price.')).toBe('staffPriceText')
    expect(errorPlace('x', { field: 'staffPriceCents' })).toBe('staffPriceText')
  })

  it('gives each combination its own staff price, sent once any is in play', () => {
    const p = shopProduct()
    const d = optionsDraftFrom(p)
    // Never had one: the body is what it always was.
    expect(optionsPayload(d).variants.every((v) => !('staffPriceCents' in v))).toBe(true)
    const ym = d.combos[1]
    const typed = updateCombo(d, ym.key, { staffPriceText: '22' })
    expect(optionsPayload(typed).variants.map((v) => v.staffPriceCents)).toEqual([null, 2200])
    // Lower than its own price ($27.00).
    expect(optionsProblems(updateCombo(d, ym.key, { staffPriceText: '27' })).combos[ym.key]?.staff).toBe(STAFF_PRICE_NOT_LOWER)
    expect(optionsProblems(updateCombo(d, ym.key, { staffPriceText: 'abc' })).combos[ym.key]?.staff).toBe(STAFF_PRICE_PROBLEM)
    // A saved one reads back, and taking it away sends null.
    const saved = shopProduct({ variants: p.variants.map((v) => (v.variantId === 'ym' ? { ...v, staffPriceCents: 2200 } : v)) })
    const back = optionsDraftFrom(saved)
    expect(back.combos[1].staffPriceText).toBe('22.00')
    expect(optionsPayload(updateCombo(back, back.combos[1].key, { staffPriceText: '' })).variants.map((v) => v.staffPriceCents)).toEqual([null, null])
  })
})

describe('Shop settings’ sibling price', () => {
  const settings = (over: Partial<ShopSettings> = {}): ShopSettings => ({
    isOpen: true, name: null, displayName: 'Maple Grove Shop', intro: null, closedMessage: null, whoCanOrder: 'anyone', offerPickup: true, offerSendHome: true,
    pickupNote: null, allowOffline: true, holdDays: 7, notifyMode: 'each', notifyExtraEmails: [], taxMode: 'added', canTakeCards: true, taxRates: [], shopPath: '/maple/shop', productsOnSale: 3,
    ...over,
  })

  it('is off unless the school set a percent, and offers 10 when ticked', () => {
    expect(settingsDraftFrom(settings())).toMatchObject({ siblingOn: false, siblingPercentText: '10' })
    expect(settingsDraftFrom(settings({ siblingPercent: 15 }))).toMatchObject({ siblingOn: true, siblingPercentText: '15' })
  })

  it('checks the percent and sends it, or null to turn it off', () => {
    const s = settings()
    const d = settingsDraftFrom(s)
    expect(settingsProblems({ ...d, siblingOn: true, siblingPercentText: '91' }).siblingPercentText).toBe(SIBLING_PROBLEM)
    expect(settingsProblems({ ...d, siblingOn: true, siblingPercentText: '0' }).siblingPercentText).toBe(SIBLING_PROBLEM)
    expect(settingsProblems({ ...d, siblingOn: false, siblingPercentText: '0' }).siblingPercentText).toBeUndefined()
    expect(settingsPatch({ ...d, siblingOn: true }, s)).toEqual({ siblingPercent: 10 })
    expect(settingsDirty({ ...d, siblingOn: true }, s)).toBe(true)
    const on = settings({ siblingPercent: 10 })
    expect(settingsPatch({ ...settingsDraftFrom(on), siblingOn: false }, on)).toEqual({ siblingPercent: null })
    expect(settingsPatch(settingsDraftFrom(on), on)).toEqual({})
    // The percent typed while unticked isn't a change.
    expect(settingsDirty({ ...settingsDraftFrom(s), siblingPercentText: '20' }, s)).toBe(false)
    expect(settingsErrorPlace('Choose a percent from 1 to 90.')).toBe('siblingPercentText')
  })
})

describe('the counter’s Staff price tick and code', () => {
  const p = shopProduct({ staffPriceCents: 2000, tax: { name: 'HST', rateMilli: 13000, archived: false } })
  p.variants = p.variants.map((v) => ({ ...v, effectiveStaffPriceCents: v.variantId === 'ym' ? 2200 : 2000 }))
  const products = counterProducts([p])

  it('reads each size’s staff price from the catalogue', () => {
    expect(products[0].sizes.map((s) => s.staffPriceCents)).toEqual([2000, 2200])
  })

  it('estimates at the staff price only when it is ticked', () => {
    const items = [{ variantId: 'ys', quantity: 1 }, { variantId: 'ym', quantity: 2 }]
    const plain = estimateCounterQuote(items, products, 'added')
    // $24.00 + 2 × $27.00 = $78.00.
    expect(plain.subtotalCents).toBe(7800)
    expect(plain.discountCents).toBeUndefined()
    const staff = estimateCounterQuote(items, products, 'added', null, { staffPrice: true })
    // $20.00 + 2 × $22.00 = $64.00, $14.00 off; HST on what is paid: $2.60 + $5.72.
    expect(staff.subtotalCents).toBe(6400)
    expect(staff.discountCents).toBe(400 + 1000)
    expect(staff.taxCents).toBe(260 + 572)
    expect(staff.lines.map((l) => l.discountLabel)).toEqual(['Staff price', 'Staff price'])
  })

  it('sends the code and the tick only when used', () => {
    const d = { ...newCounterDraft(), who: 'other' as const, name: 'Ms Torres' }
    const items = [{ variantId: 'ys', quantity: 1 }]
    const body = counterOrderBody(d, items, { clientKey: 'k', expectedTotalCents: 2260, code: 'WELCOME10', staffPrice: true })
    expect(body.code).toBe('WELCOME10')
    expect(body.staffPrice).toBe(true)
    const plain = counterOrderBody(d, items, { clientKey: 'k', expectedTotalCents: 2712 })
    expect('code' in plain || 'staffPrice' in plain).toBe(false)
  })
})

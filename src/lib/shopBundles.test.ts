import { describe, expect, it } from 'vitest'
import {
  BUNDLE_ITEMS_MAX,
  NESTED_BUNDLE,
  NO_ITEMS,
  addBundleItem,
  archiveMessage,
  archivedMessage,
  bundleChecklist,
  bundleChoices,
  bundleHandedOver,
  bundleRoom,
  bundleSaving,
  bundleStockSummary,
  bundleSubtitle,
  bundleSummary,
  bundlesGoingOffSale,
  bundlesOffSaleOf,
  bundlesSold,
  bundlesSoldTotals,
  changeChoicesHref,
  cheapestPrice,
  choiceKey,
  chooseItemLabel,
  chosenItemVariant,
  cleanChoices,
  countedLines,
  estimateParts,
  groupLines,
  groupSlipLines,
  inBundlesLabel,
  isBundle,
  itemChoiceLine,
  itemChoices,
  itemStockLine,
  itemStockNote,
  itemsCost,
  itemsDirty,
  itemsDraftFrom,
  itemsPayload,
  itemsProblem,
  itemsToChoose,
  lineKindOf,
  moveBundleItem,
  partLabel,
  partsChoices,
  partsDone,
  partsProgress,
  priceLine,
  productFactsOf,
  productOf,
  productSearchMatches,
  removeBundleItem,
  savingLabel,
  setBundleItemQuantity,
  startingPicks,
  withBundleCounts,
} from './shopBundles'
import {
  addItem,
  applyFix,
  assignChild,
  cartKeysFor,
  cartSignature,
  changeChoices,
  childSplit,
  estimateQuote,
  itemKey,
  lineFixes,
  lineKey,
  parseCart,
  placeOrderBody,
  quoteItems,
  quoteLineKey,
  setChildQuantity,
  sizeKey,
  unassignedSizes,
  type CartItem,
} from './shopCart'
import {
  addBundle,
  bundleLineMax,
  bundleRoomAtCounter,
  counterBundleChoices,
  counterOrderBody,
  counterProducts,
  estimateCounterQuote,
  itemSizeState,
  newCounterDraft,
  piecesInOrder,
} from './shopCounter'
import type { PublicBundleItem, PublicProduct, PublicShop, QuoteLine, ShopOrderLine, ShopProduct, ShopVariant } from '@/services/types/shop'

// ─── Fixtures ────────────────────────────────────────────────────────

const variant = (variantId: string, label: string, stockQty: number | null, over: Partial<ShopVariant> = {}): ShopVariant => ({
  variantId, label, optionValues: label === 'One size' ? [] : [label], priceCents: null, effectivePriceCents: 2400, stockQty, hidden: false, sortOrder: 0, soldCount: 0, ...over,
})

const product = (over: Partial<ShopProduct>): ShopProduct => ({
  productId: 'p', name: 'Product', description: null, categoryId: null, categoryName: null, status: 'active', priceCents: 2400, taxRateId: null, tax: null,
  whoCanOrder: 'shop', hasSizes: false, maxPerOrder: 5, orderBy: null, orderingClosed: false, availabilityNote: null, sortOrder: 0, images: [], variants: [],
  priceRange: null, soldCount: 0, canDelete: true, saleProblems: [], createdAt: '', updatedAt: '', ...over,
})

const polo = product({
  productId: 'p-polo', name: 'Polo shirt', hasSizes: true, options: [{ name: 'Size', values: ['Youth S', 'Youth M', 'Youth L'] }],
  variants: [variant('polo-s', 'Youth S', 10), variant('polo-m', 'Youth M', 0), variant('polo-l', 'Youth L', 2, { effectivePriceCents: 2600 })],
})
const kilt = product({
  productId: 'p-kilt', name: 'Kilt', hasSizes: true, priceCents: 3800, options: [{ name: 'Size', values: ['6', '8', '10'] }],
  variants: [variant('kilt-6', '6', null, { effectivePriceCents: 3800 }), variant('kilt-8', '8', null, { effectivePriceCents: 3800 }), variant('kilt-10', '10', null, { effectivePriceCents: 4000, hidden: true })],
})
const agenda = product({ productId: 'p-agenda', name: 'Agenda', status: 'draft', priceCents: 1200, variants: [variant('agenda', 'One size', 40, { effectivePriceCents: 1200 })] })
const noPrice = product({ productId: 'p-tie', name: 'Tie', priceCents: null, variants: [variant('tie', 'One size', null, { effectivePriceCents: null })] })
const archived = product({ productId: 'p-old', name: 'Gym shorts', status: 'archived', variants: [variant('old', 'One size', 3)] })

const kit = product({
  productId: 'b-kit', name: 'Grade 1 starter kit', kind: 'bundle', priceCents: 7000, variants: [variant('v-kit', 'One size', null, { effectivePriceCents: 7000 })],
  items: [
    { itemId: 'i1', productId: 'p-polo', name: 'Polo shirt', thumbUrl: 'polo.png', quantity: 2, status: 'active', options: [{ name: 'Size', values: ['Youth S', 'Youth M', 'Youth L'] }], combinations: 3, stockLine: 'Youth M sold out · 1 other low' },
    { itemId: 'i2', productId: 'p-kilt', name: 'Kilt', thumbUrl: null, quantity: 1, status: 'active', options: [{ name: 'Size', values: ['6', '8'] }], combinations: 2, stockLine: 'Not counted' },
    { itemId: 'i3', productId: 'p-agenda', name: 'Agenda', thumbUrl: 'agenda.png', quantity: 1, status: 'draft', options: [], combinations: 1, stockLine: 'In stock' },
  ],
  savingCents: 1800,
})

const pub = (itemId: string, name: string, quantity: number, options: { name: string; values: string[] }[], variants: PublicBundleItem['variants']): PublicBundleItem =>
  ({ itemId, productId: `p-${itemId}`, name, thumbUrl: null, quantity, options, variants })

const publicItems: PublicBundleItem[] = [
  pub('i1', 'Polo shirt', 2, [{ name: 'Size', values: ['Youth S', 'Youth M', 'Youth L'] }], [
    { variantId: 'polo-s', optionValues: ['Youth S'], label: 'Youth S', stock: 'in', left: null },
    { variantId: 'polo-m', optionValues: ['Youth M'], label: 'Youth M', stock: 'out', left: null },
    // Low: enough for one bundle (two of it).
    { variantId: 'polo-l', optionValues: ['Youth L'], label: 'Youth L', stock: 'low', left: 1 },
  ]),
  pub('i2', 'Kilt', 1, [{ name: 'Size', values: ['6', '8'] }], [
    { variantId: 'kilt-6', optionValues: ['6'], label: '6', stock: 'in', left: null },
    { variantId: 'kilt-8', optionValues: ['8'], label: '8', stock: 'in', left: null },
  ]),
  pub('i3', 'Agenda', 1, [], [{ variantId: 'agenda', optionValues: [], label: 'One size', stock: 'in', left: null }]),
]

const publicKit: PublicProduct = {
  productId: 'b-kit', name: 'Grade 1 starter kit', description: null, categoryId: null, images: [], hasSizes: false,
  variants: [{ variantId: 'v-kit', label: 'One size', priceCents: 7000, stock: 'in', left: null, maxQuantity: 5 }],
  priceRange: { minCents: 7000, maxCents: 7000 }, tax: { name: 'HST', rateMilli: 13000 }, maxPerOrder: 5, orderBy: null, availabilityNote: null, blocked: null,
  kind: 'bundle', items: publicItems, savingCents: 1800,
}

const CHOSEN = [{ itemId: 'i1', variantId: 'polo-s' }, { itemId: 'i2', variantId: 'kilt-8' }, { itemId: 'i3', variantId: 'agenda' }]

// ─── What a bundle is ────────────────────────────────────────────────

describe('what a bundle is', () => {
  it('is a bundle only when it says so: an older answer is an ordinary product, an older line an item', () => {
    expect(isBundle(kit)).toBe(true)
    expect(isBundle(polo)).toBe(false)
    expect(isBundle({})).toBe(false)
    expect(isBundle(null)).toBe(false)
    expect(lineKindOf({})).toBe('item')
    expect(lineKindOf({ kind: 'part' })).toBe('part')
    expect(lineKindOf({ kind: 'something new' })).toBe('item')
  })

  it('words its saving, and says nothing when there is none', () => {
    expect(savingLabel(1200)).toBe('Save $12.00')
    expect(savingLabel(0)).toBeNull()
    expect(savingLabel(null)).toBeNull()
    expect(savingLabel(undefined)).toBeNull()
  })
})

// ─── Choice keys ─────────────────────────────────────────────────────

describe('choice keys', () => {
  it('are the same whatever order the choices come in', () => {
    expect(choiceKey([{ itemId: 'b', variantId: '2' }, { itemId: 'a', variantId: '1' }])).toBe('a:1,b:2')
    expect(choiceKey(undefined)).toBe('')
  })

  it('keeps only readable choices, one per item, in item order', () => {
    expect(cleanChoices([{ itemId: 'i2', variantId: 'k8' }, { itemId: 'i1', variantId: 'ps' }, { itemId: 'i1', variantId: 'other' }, { itemId: 'bad id!', variantId: 'x' }, null, 'x'])).toEqual([
      { itemId: 'i1', variantId: 'ps' },
      { itemId: 'i2', variantId: 'k8' },
    ])
    expect(cleanChoices([])).toBeUndefined()
    expect(cleanChoices('nope')).toBeUndefined()
  })

  it('reads a quote line’s choices from its parts that name a combination', () => {
    expect(partsChoices([{ itemId: 'i1', variantId: 'polo-s' }, { itemId: 'i2', variantId: null }])).toEqual([{ itemId: 'i1', variantId: 'polo-s' }])
    expect(partsChoices(undefined)).toEqual([])
  })
})

// ─── The cart with bundles ───────────────────────────────────────────

describe('the cart with bundles', () => {
  it('keys a bundle’s line by its choices too, and leaves an ordinary line’s key as it was', () => {
    expect(lineKey('v1', 's1')).toBe('v1|s1')
    expect(lineKey('v1')).toBe('v1|')
    expect(lineKey('v-kit', null, CHOSEN)).toBe('v-kit||i1:polo-s,i2:kilt-8,i3:agenda')
    expect(itemKey({ variantId: 'v-kit', choices: CHOSEN, studentId: 's1' })).toBe('v-kit|s1|i1:polo-s,i2:kilt-8,i3:agenda')
  })

  it('makes two lines of one bundle with different choices, and adds up the same choices', () => {
    let cart = addItem([], 'v-kit', 1, 5, undefined, CHOSEN)
    cart = addItem(cart, 'v-kit', 1, 5, undefined, [{ itemId: 'i1', variantId: 'polo-l' }, ...CHOSEN.slice(1)])
    cart = addItem(cart, 'v-kit', 2, 5, undefined, [...CHOSEN].reverse())
    expect(cart).toHaveLength(2)
    expect(cart[0]).toMatchObject({ variantId: 'v-kit', quantity: 3 })
    expect(cart[1].choices?.[0]).toEqual({ itemId: 'i1', variantId: 'polo-l' })
    // The bundle's most per order (5) covers all its lines: room for one more, then none.
    const fuller = addItem(cart, 'v-kit', 5, 5, undefined, CHOSEN)
    expect(fuller.map((i) => i.quantity)).toEqual([4, 1])
    expect(addItem(fuller, 'v-kit', 1, 5, undefined, CHOSEN)).toEqual(fuller)
  })

  it('keeps loading a cart saved before bundles, and a saved bundle line keeps its choices', () => {
    expect(parseCart(JSON.stringify([{ variantId: 'polo-s', quantity: 2 }, { variantId: 'agenda', quantity: 1, studentId: 's-noor' }]))).toEqual([
      { variantId: 'polo-s', quantity: 2 },
      { variantId: 'agenda', quantity: 1, studentId: 's-noor' },
    ])
    const saved = JSON.stringify([{ variantId: 'v-kit', quantity: 1, choices: [CHOSEN[1], CHOSEN[0], CHOSEN[2]] }, { variantId: 'v-kit', quantity: 1, choices: 'garbage' }])
    const cart = parseCart(saved)
    expect(cart).toEqual([{ variantId: 'v-kit', quantity: 1, choices: CHOSEN }, { variantId: 'v-kit', quantity: 1 }])
  })

  it('sends a bundle’s choices with the quote and the order, a guest’s too', () => {
    const cart: CartItem[] = [{ variantId: 'polo-s', quantity: 1 }, { variantId: 'v-kit', quantity: 2, studentId: 's1', choices: CHOSEN }]
    expect(quoteItems(cart)).toEqual([{ variantId: 'polo-s', quantity: 1 }, { variantId: 'v-kit', quantity: 2, studentId: 's1', choices: CHOSEN }])
    const draft = { name: 'A', email: 'a@b.co', phone: '', studentName: 'Kid', studentGrade: '', note: '', fulfilment: 'pickup' as const, method: 'office' as const }
    const body = placeOrderBody(draft, cart, { clientKey: 'k', guest: true, expectedTotalCents: 100 })
    expect(body.items).toEqual([{ variantId: 'polo-s', quantity: 1 }, { variantId: 'v-kit', quantity: 2, choices: CHOSEN }])
  })

  it('changes the quote’s signature when the choices change', () => {
    const a = cartSignature([{ variantId: 'v-kit', quantity: 1, choices: CHOSEN }])
    const b = cartSignature([{ variantId: 'v-kit', quantity: 1, choices: [{ itemId: 'i1', variantId: 'polo-l' }, ...CHOSEN.slice(1)] }])
    expect(a).not.toBe(b)
  })

  it('“Choose again” moves a line to its new choices, joining one that has them', () => {
    const other = [{ itemId: 'i1', variantId: 'polo-l' }, ...CHOSEN.slice(1)]
    const cart: CartItem[] = [{ variantId: 'v-kit', quantity: 2, choices: CHOSEN }, { variantId: 'polo-s', quantity: 1 }]
    const key = itemKey(cart[0])
    expect(changeChoices(cart, key, other)).toEqual([{ variantId: 'v-kit', quantity: 2, choices: other }, { variantId: 'polo-s', quantity: 1 }])
    const both: CartItem[] = [...cart, { variantId: 'v-kit', quantity: 1, choices: other }]
    expect(changeChoices(both, key, other)).toEqual([{ variantId: 'polo-s', quantity: 1 }, { variantId: 'v-kit', quantity: 3, choices: other }])
  })

  it('says who a bundle is for as one thing, keeping its choices', () => {
    const cart: CartItem[] = [{ variantId: 'v-kit', quantity: 2, choices: CHOSEN }, { variantId: 'v-kit', quantity: 1, choices: [{ itemId: 'i1', variantId: 'polo-l' }] }]
    const size = sizeKey(cart[0])
    expect(unassignedSizes(cart)).toEqual([size, sizeKey(cart[1])])
    expect(childSplit(cart, size).total).toBe(2)
    const mine = assignChild(cart, size, 's-noor')
    expect(mine[0]).toEqual({ variantId: 'v-kit', quantity: 2, studentId: 's-noor', choices: CHOSEN })
    expect(mine[1]).toEqual(cart[1])
    const split = setChildQuantity(cart, size, 's-zayd', 1, 5)
    expect(split.find((i) => i.studentId === 's-zayd')).toEqual({ variantId: 'v-kit', quantity: 1, studentId: 's-zayd', choices: CHOSEN })
  })

  it('finds a gone bundle’s cart line, whose quote line has no parts', () => {
    const cart: CartItem[] = [{ variantId: 'v-kit', quantity: 2, choices: CHOSEN }]
    const gone = [{ variantId: 'v-kit', studentId: null, kind: 'bundle', parts: [] }] as unknown as QuoteLine[]
    expect(cartKeysFor(cart, gone)).toEqual([itemKey(cart[0])])
  })

  it('finds each quote line’s cart line, even when the server filled in an item itself', () => {
    const cart: CartItem[] = [{ variantId: 'polo-s', quantity: 1 }, { variantId: 'v-kit', quantity: 1, choices: CHOSEN.slice(0, 2) }]
    const lines = [
      { variantId: 'polo-s', studentId: null },
      { variantId: 'v-kit', studentId: null, parts: CHOSEN.map((c) => ({ ...c, name: '', label: null, quantity: 1, problem: null })) },
    ] as QuoteLine[]
    expect(quoteLineKey(lines[1])).not.toBe(itemKey(cart[1]))
    expect(cartKeysFor(cart, lines)).toEqual([itemKey(cart[0]), itemKey(cart[1])])
  })

  it('offers a bundle’s fixes: fewer bundles, or go back and choose again', () => {
    const limited = { problem: { code: 'LIMITED' as const, message: 'Only 2 of Polo shirt · Youth L left.', availableQuantity: 1 }, studentId: null, kind: 'bundle' as const }
    expect(lineFixes(limited)).toEqual([{ kind: 'lower', quantity: 1, label: 'Change to 1' }, { kind: 'choose', label: 'Choose again' }])
    const sold = { problem: { code: 'SOLD_OUT' as const, message: 'Polo shirt · Youth M is sold out.' }, studentId: null, kind: 'bundle' as const }
    expect(lineFixes(sold).map((f) => f.kind)).toEqual(['choose', 'remove'])
    const choose = { problem: { code: 'CHOOSE_ITEMS' as const, message: 'Choose a size for Polo shirt.' }, studentId: null, kind: 'bundle' as const }
    expect(lineFixes(choose)[0]).toEqual({ kind: 'choose', label: 'Choose now' })
    const gone = { problem: { code: 'GONE' as const, message: 'This item isn’t sold any more.' }, studentId: null, kind: 'bundle' as const }
    expect(lineFixes(gone)).toEqual([{ kind: 'remove', label: 'Remove' }])
    // Choosing again happens on the bundle's page: the cart stays as it is.
    const cart: CartItem[] = [{ variantId: 'v-kit', quantity: 1, choices: CHOSEN }]
    expect(applyFix(cart, { variantId: 'v-kit', studentId: null }, { kind: 'choose', label: 'Choose again' })).toEqual(cart)
    expect(changeChoicesHref('/maple/shop/b-kit', 'v-kit||a:1')).toBe('/maple/shop/b-kit?change=v-kit%7C%7Ca%3A1')
  })

  it('estimates a bundle’s line with its items before the server answers', () => {
    const shop = { products: [publicKit], taxMode: 'added' } as Pick<PublicShop, 'products' | 'taxMode'>
    const q = estimateQuote([{ variantId: 'v-kit', quantity: 2, choices: CHOSEN }], shop)
    expect(q.lines[0]).toMatchObject({ kind: 'bundle', name: 'Grade 1 starter kit', sizeLabel: null, unitPriceCents: 7000, amountCents: 14000 })
    expect(q.lines[0].parts).toEqual([
      { itemId: 'i1', name: 'Polo shirt', label: 'Youth S', quantity: 4, variantId: 'polo-s', problem: null },
      { itemId: 'i2', name: 'Kilt', label: '8', quantity: 2, variantId: 'kilt-8', problem: null },
      { itemId: 'i3', name: 'Agenda', label: null, quantity: 2, variantId: 'agenda', problem: null },
    ])
    expect(q.taxCents).toBe(1820)
  })
})

// ─── The family's page ───────────────────────────────────────────────

describe('choosing a bundle’s items', () => {
  it('starts each item where it can, and asks only the items with something to choose', () => {
    const picks = startingPicks(publicItems)
    expect(Object.keys(picks)).toEqual(['i1', 'i2'])
    expect(picks.i1).toEqual([null])
    expect(chosenItemVariant(publicItems[2], picks)?.variantId).toBe('agenda')
    expect(itemsToChoose(publicItems, picks).map((i) => i.name)).toEqual(['Polo shirt', 'Kilt'])
    expect(chooseItemLabel(publicItems[0], picks)).toBe('Choose a size for Polo shirt')
    expect(bundleChoices(publicItems, picks)).toBeNull()
  })

  it('never holds up Add to cart for an item with nothing to choose', () => {
    // The server sends no options for an item with one combination, and may send none of its variants.
    const bare = pub('i8', 'Lanyard', 1, [], [])
    const two = pub('i7', 'Tie', 1, [], [
      { variantId: 't-old', optionValues: [], label: 'One size', stock: 'out', left: null },
      { variantId: 't-new', optionValues: [], label: 'One size', stock: 'in', left: null },
    ])
    const items = [publicItems[2], bare, two]
    expect(itemsToChoose(items, {})).toEqual([])
    expect(bundleChoices(items, {})).toEqual([{ itemId: 'i3', variantId: 'agenda' }, { itemId: 'i7', variantId: 't-new' }])
  })

  it('starts on the only combination an item can be had in', () => {
    const one = pub('i9', 'Hat', 1, [{ name: 'Colour', values: ['Navy', 'Red'] }], [
      { variantId: 'h-n', optionValues: ['Navy'], label: 'Navy', stock: 'in', left: null },
      { variantId: 'h-r', optionValues: ['Red'], label: 'Red', stock: 'out', left: null },
    ])
    expect(startingPicks([one]).i9).toEqual(['Navy'])
  })

  it('comes back to change a cart line on that line’s choices, when they can still be had', () => {
    const picks = startingPicks(publicItems, [{ itemId: 'i1', variantId: 'polo-l' }, { itemId: 'i2', variantId: 'kilt-6' }])
    expect(picks).toEqual({ i1: ['Youth L'], i2: ['6'] })
    expect(bundleChoices(publicItems, picks)).toEqual([{ itemId: 'i1', variantId: 'polo-l' }, { itemId: 'i2', variantId: 'kilt-6' }, { itemId: 'i3', variantId: 'agenda' }])
    // Sold out since: that item starts unchosen.
    expect(startingPicks(publicItems, [{ itemId: 'i1', variantId: 'polo-m' }]).i1).toEqual([null])
  })

  it('says how many more bundles can go in the cart: its own most, and an item that is low', () => {
    expect(bundleRoom(publicKit, null, [])).toBe(5)
    expect(bundleRoom(publicKit, CHOSEN, [{ variantId: 'v-kit', quantity: 2, choices: CHOSEN }])).toBe(3)
    // Youth L makes one more bundle.
    const large = [{ itemId: 'i1', variantId: 'polo-l' }, ...CHOSEN.slice(1)]
    expect(bundleRoom(publicKit, large, [])).toBe(1)
    expect(bundleRoom(publicKit, large, [{ variantId: 'v-kit', quantity: 1, choices: large }])).toBe(0)
    expect(bundleRoom(publicKit, [{ itemId: 'i1', variantId: 'polo-m' }, ...CHOSEN.slice(1)], [])).toBe(0)
  })

  it('notes an item’s stock without a number above 3', () => {
    expect(itemStockNote(publicItems[0].variants[1])).toBe('Sold out')
    expect(itemStockNote({ stock: 'low', left: 3 })).toBe('Only 3 left')
    // Two of it in each bundle: `left` counts bundles.
    expect(itemStockNote(publicItems[0].variants[2], 2)).toBe('Only enough for 1 bundle')
    expect(itemStockNote({ stock: 'low', left: 2 }, 2)).toBe('Only enough for 2 bundles')
    expect(itemStockNote({ stock: 'low', left: 9 })).toBe('Only a few left')
    expect(itemStockNote(publicItems[0].variants[0])).toBeNull()
  })

  it('says what’s in it on its card, unless the office wrote a note', () => {
    expect(bundleSubtitle(publicKit)).toBe('Polo shirt × 2, Kilt and Agenda')
    expect(bundleSubtitle({ ...publicKit, availabilityNote: 'Arrives in January' })).toBe('Arrives in January')
  })
})

describe('a bundle line’s items and its summary', () => {
  it('estimates each part: the chosen one, an item without options its only one, and none still to choose', () => {
    const parts = estimateParts(publicItems, [{ itemId: 'i1', variantId: 'polo-l' }], 1)
    expect(parts.map((p) => [p.name, p.label, p.quantity, p.variantId])).toEqual([
      ['Polo shirt', 'Youth L', 2, 'polo-l'],
      ['Kilt', null, 1, null],
      ['Agenda', null, 1, 'agenda'],
    ])
  })

  it('reads as the spec’s summary line', () => {
    const parts = [
      { name: 'Polo shirt', label: 'Youth M', quantity: 1 },
      { name: 'Kilt', label: '8', quantity: 1 },
      { name: 'Agenda', label: null, quantity: 1 },
    ]
    expect(bundleSummary('Grade 1 starter kit', parts)).toBe('Grade 1 starter kit (Polo shirt · Youth M, Kilt · 8, Agenda)')
    expect(bundleSummary('Kit', [])).toBe('Kit')
  })

  it('says how many of an item one bundle holds', () => {
    expect(partLabel({ name: 'Polo shirt', label: 'Youth S', quantity: 4 }, 2)).toBe('Polo shirt × 2 · Youth S')
    expect(partLabel({ name: 'Kilt', sizeLabel: '8', quantity: 2 }, 2)).toBe('Kilt · 8')
    expect(partLabel({ name: 'Agenda', label: null, quantity: 1 })).toBe('Agenda')
  })
})

// ─── The office's editor ─────────────────────────────────────────────

describe('the bundle editor’s items', () => {
  it('reads the saved items, an older answer as none', () => {
    expect(itemsDraftFrom(kit).items.map((i) => [i.itemId, i.name, i.quantity])).toEqual([['i1', 'Polo shirt', 2], ['i2', 'Kilt', 1], ['i3', 'Agenda', 1]])
    expect(itemsDraftFrom(polo).items).toEqual([])
  })

  it('adds a product once, never a bundle, an archived one, or a thirteenth', () => {
    const start = itemsDraftFrom(kit)
    const added = addBundleItem(start, noPrice)
    expect(added.refused).toBeNull()
    expect(added.draft.items[3]).toMatchObject({ itemId: null, productId: 'p-tie', name: 'Tie', quantity: 1, options: [], combinations: 1, stockLine: 'Not counted' })
    // One combination that can be chosen: nothing to choose, as the server sends it.
    const oneLeft = { ...polo, productId: 'p-one', name: 'One', variants: polo.variants.map((v, i) => ({ ...v, hidden: i > 0 })) }
    expect(addBundleItem(start, oneLeft).draft.items[3]).toMatchObject({ options: [], combinations: 1 })
    expect(addBundleItem(start, polo).refused).toBe('Add Polo shirt once and set how many.')
    expect(addBundleItem(start, kit).refused).toBe(NESTED_BUNDLE)
    expect(addBundleItem(start, archived).refused).toBe('Gym shorts is archived. Restore it first.')
    let many = { items: [] as ReturnType<typeof itemsDraftFrom>['items'] }
    for (let n = 0; n < BUNDLE_ITEMS_MAX; n++) many = addBundleItem(many, product({ productId: `x${n}`, name: `X${n}`, variants: [variant(`v${n}`, 'One size', null)] })).draft
    expect(addBundleItem(many, noPrice).refused).toBe('A bundle can have up to 12 items.')
  })

  it('sets how many from 1 to 10, moves and removes, and knows when it changed', () => {
    const start = itemsDraftFrom(kit)
    expect(itemsDirty(start, kit)).toBe(false)
    expect(setBundleItemQuantity(start, 'i2', 14).items[1].quantity).toBe(10)
    expect(setBundleItemQuantity(start, 'i2', 0).items[1].quantity).toBe(1)
    const moved = moveBundleItem(start, 'i3', -1)
    expect(moved.items.map((i) => i.itemId)).toEqual(['i1', 'i3', 'i2'])
    expect(itemsDirty(moved, kit)).toBe(true)
    expect(itemsDirty(setBundleItemQuantity(start, 'i1', 2), kit)).toBe(false)
    const fewer = removeBundleItem(start, 'i1')
    expect(fewer.items).toHaveLength(2)
    expect(itemsProblem(fewer)).toBeNull()
    expect(itemsProblem(removeBundleItem(removeBundleItem(fewer, 'i2'), 'i3'))).toBe(NO_ITEMS)
  })

  it('sends the items with their ids, a new one without', () => {
    const next = addBundleItem(itemsDraftFrom(kit), noPrice).draft
    expect(itemsPayload(next)).toEqual({
      items: [
        { itemId: 'i1', productId: 'p-polo', quantity: 2 },
        { itemId: 'i2', productId: 'p-kilt', quantity: 1 },
        { itemId: 'i3', productId: 'p-agenda', quantity: 1 },
        { productId: 'p-tie', quantity: 1 },
      ],
    })
  })

  it('offers the school’s products to add: no bundles, nothing archived, not itself, marking what is in', () => {
    const list = itemChoices([polo, kilt, agenda, noPrice, archived, kit], itemsDraftFrom(kit), 'b-kit')
    expect(list.map((x) => [x.product.name, x.added])).toEqual([['Polo shirt', true], ['Kilt', true], ['Agenda', true], ['Tie', false]])
    expect(itemChoices([polo, kilt], { items: [] }, 'b-kit', 'kil').map((x) => x.product.name)).toEqual(['Kilt'])
  })

  it('says what the family will choose for each item', () => {
    expect(itemChoiceLine({ options: [{ name: 'Size', values: [] }], combinations: 3 })).toBe('They choose: Size · 3 choices')
    expect(itemChoiceLine({ options: [{ name: 'Size', values: [] }, { name: 'Colour', values: [] }], combinations: 12 })).toBe('They choose: Size and Colour · 12 choices')
    expect(itemChoiceLine({ options: [], combinations: 1 })).toBe('Nothing to choose')
    expect(itemChoiceLine({ options: [], combinations: 0 })).toBe('Nothing can be chosen')
  })

  it('notes each item’s stock for how many of it one bundle holds', () => {
    expect(itemStockLine(polo, 1)).toBe('Youth M sold out · 1 other low')
    // Two per bundle: Youth L's 2 is just enough, and low.
    expect(itemStockLine(polo, 3)).toBe('2 sold out')
    expect(itemStockLine(kilt)).toBe('Not counted')
    // A size that is a number says so.
    expect(itemStockLine({ ...kilt, variants: [variant('k6', '6', 0), variant('k8', '8', 9)] })).toBe('Size 6 sold out')
    expect(itemStockLine(agenda)).toBe('In stock')
    expect(itemStockLine(product({ variants: [variant('a', 'One size', 2)] }))).toBe('2 left')
    expect(itemStockLine(product({ variants: [variant('a', 'One size', 1)] }), 2)).toBe('Sold out')
    expect(itemStockLine(product({ hasSizes: true, options: [{ name: 'Size', values: ['S', 'M'] }], variants: [variant('s', 'S', 10), variant('m', 'M', 20)] }))).toBe('All in stock')
    expect(itemStockLine(product({ hasSizes: true, options: [{ name: 'Size', values: ['S', 'M'] }], variants: [variant('s', 'S', 2), variant('m', 'M', 1)] }))).toBe('2 low')
    expect(itemStockLine(product({ variants: [variant('a', 'One size', 5, { hidden: true })] }))).toBe('Nothing can be chosen')
  })
})

describe('the price and the saving', () => {
  it('prices each item at its cheapest combination that could be chosen', () => {
    expect(cheapestPrice(polo)).toBe(2400)
    expect(cheapestPrice(kilt)).toBe(3800)
    expect(cheapestPrice(noPrice)).toBeNull()
  })

  it('works out what the items cost on their own, and the saving', () => {
    const cost = itemsCost(itemsDraftFrom(kit).items, [polo, kilt, agenda])
    // 2 × 24 + 38 + 12
    expect(cost).toEqual({ cents: 9800, unpriced: [] })
    expect(bundleSaving(7000, cost)).toBe(2800)
    expect(bundleSaving(9800, cost)).toBeNull()
    expect(priceLine(7000, cost)).toBe('On their own the items cost $98.00. Families save $28.00.')
    expect(priceLine(12000, cost)).toBe('On their own the items cost $98.00. The bundle doesn’t cost less, so no saving is shown.')
    expect(priceLine(null, cost)).toBe('On their own the items cost $98.00.')
  })

  it('shows no saving when an item has no price of its own', () => {
    const cost = itemsCost([{ productId: 'p-tie', name: 'Tie', quantity: 1 }, { productId: 'p-polo', name: 'Polo shirt', quantity: 1 }], [polo, noPrice])
    expect(cost.cents).toBeNull()
    expect(priceLine(7000, cost)).toBe('Tie has no price of its own, so no saving is shown.')
    expect(priceLine(7000, itemsCost([], []))).toBeNull()
  })

  it('says nothing about a product it can’t see (the list didn’t load)', () => {
    const cost = itemsCost(itemsDraftFrom(kit).items, [])
    expect(cost).toEqual({ cents: null, unpriced: [] })
    expect(priceLine(7000, cost)).toBeNull()
    // One it can see without a price is still named.
    expect(itemsCost([{ productId: 'p-tie', name: 'Tie', quantity: 1 }, { productId: 'p-gone', name: 'Gone', quantity: 1 }], [noPrice]).unpriced).toEqual(['Tie'])
  })
})

describe('before a bundle can go on sale', () => {
  it('lists a bundle’s own needs, each item’s problems under “Every item can be chosen”', () => {
    const list = bundleChecklist([
      'Give it a price.',
      'Gym shorts is archived. Restore it or take it out.',
      'Tie has nothing that can be chosen.',
      'Your shop needs a way to be paid: connect Stripe, or allow paying at the office in Shop settings.',
      'Something new from the server.',
    ])
    expect(list.map((i) => [i.key, i.done])).toEqual([['name', true], ['price', false], ['items', true], ['choosable', false], ['payment', false], ['other-0', false]])
    expect(list[3].detail).toBe('Gym shorts is archived. Restore it or take it out. Tie has nothing that can be chosen.')
    expect(list[5].label).toBe('Something new from the server.')
    expect(bundleChecklist([]).every((i) => i.done)).toBe(true)
    expect(bundleChecklist(['Add at least one item.']).find((i) => i.key === 'items')?.done).toBe(false)
  })
})

// ─── Products ────────────────────────────────────────────────────────

describe('Products and bundles', () => {
  it('says “3 items” where a product shows its sizes', () => {
    expect(productFactsOf(kit)).toBe('3 items · no photo')
    expect(productFactsOf(polo)).toBe('3 sizes · no photo')
  })

  it('shows a bundle’s stock as its items’ sold-out and low ones', () => {
    expect(bundleStockSummary(kit.items ?? [])).toEqual({ chips: [{ label: 'Polo shirt · Youth M sold out', tone: 'out' }], more: 0, text: null })
    expect(bundleStockSummary([{ name: 'Kilt', stockLine: 'All in stock' }])).toEqual({ chips: [], more: 0, text: 'From its items' })
  })

  it('finds a bundle by its items’ names', () => {
    expect(productSearchMatches(kit, 'kilt')).toBe(true)
    expect(productSearchMatches(kit, 'starter')).toBe(true)
    expect(productSearchMatches(kit, 'hoodie')).toBe(false)
    expect(productSearchMatches(polo, 'youth m')).toBe(true)
  })

  it('says which bundles a product is in, and which go back to drafts when it is archived', () => {
    const inTwo = { ...polo, inBundles: [{ productId: 'b1', name: 'Grade 1 starter kit', status: 'active' as const }, { productId: 'b2', name: 'Spirit pack', status: 'draft' as const }] }
    expect(inBundlesLabel(inTwo.inBundles)).toBe('In 2 bundles')
    expect(inBundlesLabel([])).toBeNull()
    expect(bundlesGoingOffSale(inTwo)).toEqual(['Grade 1 starter kit'])
    expect(archiveMessage(inTwo)).toBe('It comes off sale and moves to Archived. Past orders keep it, and you can restore it to drafts later. Grade 1 starter kit goes back to drafts too: it can’t be sold without it.')
    expect(archiveMessage(polo)).toBe('It comes off sale and moves to Archived. Past orders keep it, and you can restore it to drafts later.')
    expect(archivedMessage('Polo shirt', ['Grade 1 starter kit', 'Spirit pack'])).toBe('Polo shirt is archived. Grade 1 starter kit and Spirit pack went back to drafts.')
    expect(archivedMessage('Polo shirt', [])).toBe('Polo shirt is archived')
  })

  it('reads the bundles taken off sale and the product from the status answer, whatever its shape', () => {
    expect(bundlesOffSaleOf({ ...polo, bundlesOffSale: ['Kit', 3, ''] })).toEqual(['Kit'])
    expect(bundlesOffSaleOf(polo)).toEqual([])
    expect(productOf({ ...polo, bundlesOffSale: [] }).productId).toBe('p-polo')
    expect(productOf({ product: polo, bundlesOffSale: [] }).productId).toBe('p-polo')
  })
})

// ─── The office's orders ─────────────────────────────────────────────

const line = (lineId: string, over: Partial<ShopOrderLine> = {}): ShopOrderLine => ({
  lineId, productId: 'p', variantId: 'v', name: lineId, sizeLabel: null, thumbUrl: null, quantity: 1, unitPriceCents: 0, amountCents: 0,
  studentId: null, studentName: null, studentGrade: null, handedOver: 0, handedOverAt: null, handedOverBy: null, canSwap: false, ...over,
})

describe('a bundle on an order', () => {
  const lines = [
    line('a', { quantity: 1 }),
    line('b', { kind: 'bundle', quantity: 2, amountCents: 14000 }),
    line('b1', { kind: 'part', parentLineId: 'b', quantity: 4, handedOver: 4 }),
    line('b2', { kind: 'part', parentLineId: 'b', quantity: 2, handedOver: 1 }),
    line('c', { kind: 'item', quantity: 3 }),
  ]

  it('puts a bundle’s items under it, and leaves an ordinary order as it was', () => {
    expect(groupLines(lines).map((g) => [g.line.lineId, g.parts.map((p) => p.lineId)])).toEqual([['a', []], ['b', ['b1', 'b2']], ['c', []]])
    expect(groupLines([line('x'), line('y')]).map((g) => g.parts.length)).toEqual([0, 0])
    // A part naming no bundle on the list follows the one before it.
    expect(groupLines([line('b', { kind: 'bundle' }), line('p', { kind: 'part', parentLineId: 'gone' })])[0].parts.map((p) => p.lineId)).toEqual(['p'])
  })

  it('counts items and a bundle’s items, never the bundle’s own line', () => {
    expect(countedLines(lines).map((l) => l.lineId)).toEqual(['a', 'b1', 'b2', 'c'])
  })

  it('works out the bundle’s own count from its items, at once after a tick', () => {
    // Both polos of one kit and its kilt: one whole kit.
    expect(bundleHandedOver({ quantity: 2, handedOver: 0 }, [{ quantity: 4, handedOver: 4 }, { quantity: 2, handedOver: 1 }])).toBe(1)
    expect(bundleHandedOver({ quantity: 2, handedOver: 0 }, [{ quantity: 4, handedOver: 1 }, { quantity: 2, handedOver: 2 }])).toBe(0)
    expect(bundleHandedOver({ quantity: 2, handedOver: 0 }, [{ quantity: 4, handedOver: 4 }, { quantity: 2, handedOver: 2 }])).toBe(2)
    expect(bundleHandedOver({ quantity: 2, handedOver: 0 }, [{ quantity: 4, handedOver: 3 }, { quantity: 2, handedOver: 2 }])).toBe(1)
    const ticked = withBundleCounts(lines.map((l) => (l.lineId === 'b2' ? { ...l, handedOver: 2 } : l)))
    expect(ticked.find((l) => l.lineId === 'b')?.handedOver).toBe(2)
  })

  it('reads “2 of 3 handed over” on the bundle’s row', () => {
    expect(partsProgress([{ quantity: 1, handedOver: 1 }, { quantity: 1, handedOver: 1 }, { quantity: 1, handedOver: 0 }])).toBe('2 of 3 handed over')
    expect(partsProgress([{ quantity: 1, handedOver: 0 }])).toBeNull()
    expect(partsProgress([{ quantity: 2, handedOver: 2 }, { quantity: 1, handedOver: 1 }])).toBe('All 3 handed over')
    expect(partsDone([{ quantity: 2, handedOver: 2 }])).toBe(true)
    expect(partsDone([])).toBe(false)
  })

  it('groups a packing slip’s lines, which may carry no ids, by order', () => {
    const slip = [
      { name: 'Kit', kind: 'bundle' as const },
      { name: 'Polo', kind: 'part' as const },
      { name: 'Kilt', kind: 'part' as const },
      { name: 'Hoodie' },
      { name: 'Stray', kind: 'part' as const },
    ]
    expect(groupSlipLines(slip).map((g) => [g.line.name, g.parts.map((p) => p.name)])).toEqual([['Kit', ['Polo', 'Kilt']], ['Hoodie', []], ['Stray', []]])
  })

  it('lists bundles sold, from an answer that may not have them', () => {
    const rows = [{ productId: 'b', name: 'Kit', ordered: 3, amountCents: 21000 }, { productId: null, name: 'Old pack', ordered: 1, amountCents: 5000 }]
    expect(bundlesSold({ bundles: rows })).toEqual(rows)
    expect(bundlesSold({})).toEqual([])
    expect(bundlesSoldTotals(rows)).toEqual({ ordered: 4, amountCents: 26000 })
  })
})

// ─── The counter ─────────────────────────────────────────────────────

describe('a bundle at the counter', () => {
  const products = counterProducts([polo, kilt, agenda, kit])
  const bundle = products.find((p) => p.kind === 'bundle')!

  it('sells a bundle with its items, each with what can be chosen (whatever its price)', () => {
    expect(bundle).toMatchObject({ name: 'Grade 1 starter kit', priceLabel: '$70.00', kind: 'bundle', savingCents: 1800 })
    expect(bundle.sizes).toEqual([{ variantId: 'v-kit', label: 'One size', optionValues: [], priceCents: 7000, stockQty: null }])
    expect(bundle.items?.map((i) => [i.name, i.options.map((o) => o.values.join('/')), i.sizes.map((s) => s.variantId)])).toEqual([
      ['Polo shirt', ['Youth S/Youth M/Youth L'], ['polo-s', 'polo-m', 'polo-l']],
      // Its hidden size can't be chosen.
      ['Kilt', ['6/8'], ['kilt-6', 'kilt-8']],
      ['Agenda', [], ['agenda']],
    ])
  })

  it('chooses each item, then adds the bundle while its items’ stock allows', () => {
    const picks = { i1: ['Youth L'], i2: ['8'] }
    const choices = counterBundleChoices(bundle, picks)
    expect(choices).toEqual([{ itemId: 'i1', variantId: 'polo-l' }, { itemId: 'i2', variantId: 'kilt-8' }, { itemId: 'i3', variantId: 'agenda' }])
    expect(counterBundleChoices(bundle, { i1: ['Youth L'] })).toBeNull()
    // Youth L has 2, two per bundle: one bundle.
    expect(bundleRoomAtCounter(bundle, choices!, [], products)).toBe(1)
    const one = addBundle([], bundle, choices!, products)
    expect(one).toEqual([{ variantId: 'v-kit', quantity: 1, choices }])
    expect(addBundle(one, bundle, choices!, products)).toEqual(one)
    expect(piecesInOrder(one, products).get('polo-l')).toBe(2)
    expect(bundleLineMax(one[0], bundle, one, products)).toBe(1)
    expect(itemSizeState({ variantId: 'polo-l', stockQty: 2 }, { quantity: 2 }, piecesInOrder(one, products))).toEqual({ canAdd: false, note: 'All in the order', tone: 'low' })
    expect(itemSizeState({ variantId: 'polo-m', stockQty: 0 }, { quantity: 2 }, new Map())).toEqual({ canAdd: false, note: 'Sold out', tone: 'out' })
  })

  it('estimates the bundle’s line and sends its choices', () => {
    const order = [{ variantId: 'v-kit', quantity: 1, choices: CHOSEN }]
    const q = estimateCounterQuote(order, products, 'added')
    expect(q.lines[0]).toMatchObject({ kind: 'bundle', amountCents: 7000, sizeLabel: null })
    expect(q.lines[0].parts?.map((p) => [p.name, p.label, p.quantity])).toEqual([['Polo shirt', 'Youth S', 2], ['Kilt', '8', 1], ['Agenda', null, 1]])
    const body = counterOrderBody(newCounterDraft(), order, { clientKey: 'k', expectedTotalCents: 7000 })
    expect(body.items).toEqual([{ variantId: 'v-kit', quantity: 1, choices: CHOSEN }])
  })

  it('leaves out a bundle without a price or without items', () => {
    const list = counterProducts([{ ...kit, items: [] }, { ...kit, productId: 'b2', priceCents: null, variants: [variant('v2', 'One size', null, { effectivePriceCents: null })] }])
    expect(list).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import type { ShopProduct, ShopSettings, ShopVariant, StockRow } from '@/services/types/shop'
import {
  BANNER_HINT,
  GET_ORDER_PROBLEM,
  LOW_STOCK_AT_PROBLEM,
  PHOTO_LIMIT,
  PHOTO_TOO_BIG,
  PHOTO_TYPE,
  PRICE_PROBLEM,
  SALE_PROBLEMS,
  COMMON_COLOURS,
  chooseLabel,
  combinationLabel,
  draftLimits,
  hasOptions,
  normalizeOptions,
  pluralWord,
  stockProducts,
  toggleGrade,
  variantWords,
  whoCanBuyNote,
  adjustInput,
  adjustProblem,
  adjustResult,
  altProblem,
  categoryNameProblem,
  countLabel,
  detailsDirty,
  detailsDraftFrom,
  detailsPatch,
  detailsProblems,
  errorPlace,
  filterStockRows,
  findCategoryByName,
  fileSizeLabel,
  isRealDate,
  moveItem,
  moveWithinGroup,
  movementChange,
  movementReasonLabel,
  newAdjustDraft,
  parseEmailList,
  parseWholeNumber,
  photoFileProblem,
  planPhotoUploads,
  priceLabel,
  priceRangeLabel,
  productChip,
  productFacts,
  productMatches,
  productNameProblem,
  productPriceLabel,
  productStockSummary,
  productTaxChoices,
  productWhoChoices,
  saleChecklist,
  holdDaysLine,
  NO_WAY_TO_PAY,
  NOT_IN_SHOP_YET,
  OPEN_PROBLEMS,
  cantOpenProblems,
  linkLabel,
  lowMark,
  lowStockSettings,
  openProblems,
  planBannerUpload,
  productShopPath,
  settingsDirty,
  settingsDraftFrom,
  settingsErrorPlace,
  settingsPatch,
  settingsProblems,
  shortDate,
  statusChangedMessage,
  statusLabel,
  statusMoves,
  stockCounts,
  stockLabel,
  stockNeedsAttention,
  stockRowName,
  stockTone,
  stockToneAt,
  tabLabel,
  worthAdding,
} from './shop'

const NOW = new Date(2026, 10, 30) // Nov 30, 2026

const variant = (over: Partial<ShopVariant> = {}): ShopVariant => ({
  variantId: over.variantId ?? `v-${over.label ?? 'one'}`,
  label: 'One size',
  priceCents: null,
  effectivePriceCents: 1800,
  stockQty: null,
  hidden: false,
  sortOrder: 0,
  soldCount: 0,
  ...over,
})

const product = (over: Partial<ShopProduct> = {}): ShopProduct => ({
  productId: 'p1',
  name: 'Gym shorts',
  description: null,
  categoryId: null,
  categoryName: null,
  status: 'draft',
  priceCents: 1800,
  taxRateId: null,
  tax: null,
  whoCanOrder: 'shop',
  hasSizes: false,
  maxPerOrder: 10,
  orderBy: null,
  orderingClosed: false,
  availabilityNote: null,
  sortOrder: 0,
  images: [],
  variants: [variant()],
  priceRange: { minCents: 1800, maxCents: 1800 },
  soldCount: 0,
  canDelete: true,
  saleProblems: [],
  createdAt: '2026-11-30T12:00:00Z',
  updatedAt: '2026-11-30T12:00:00Z',
  ...over,
})

const sized = (labels: string[], over: Partial<ShopVariant>[] = []) =>
  product({
    hasSizes: true,
    variants: labels.map((label, i) => variant({ variantId: `v${i}`, label, sortOrder: i, ...over[i] })),
  })

const settings = (over: Partial<ShopSettings> = {}): ShopSettings => ({
  isOpen: false,
  name: null,
  displayName: 'Maple Grove Shop',
  intro: null,
  closedMessage: null,
  whoCanOrder: 'anyone',
  offerPickup: true,
  offerSendHome: true,
  pickupNote: null,
  allowOffline: true,
  holdDays: 7,
  notifyMode: 'each',
  notifyExtraEmails: [],
  taxMode: 'added',
  canTakeCards: false,
  taxRates: [],
  shopPath: '/maple-grove/shop',
  productsOnSale: 0,
  ...over,
})

describe('words', () => {
  it('counts', () => {
    expect(countLabel(0, 'photo')).toBe('no photo')
    expect(countLabel(1, 'photo')).toBe('1 photo')
    expect(countLabel(3, 'photo')).toBe('3 photos')
  })

  it('reads dates as calendar days, never shifted by time zone', () => {
    expect(isRealDate('2026-12-05')).toBe(true)
    expect(isRealDate('2026-02-30')).toBe(false)
    expect(isRealDate('2026-1-5')).toBe(false)
    expect(shortDate('2026-12-05', NOW)).toBe('Dec 5')
    expect(shortDate('2027-01-12', NOW)).toBe('Jan 12, 2027')
  })
})

describe('status', () => {
  it('names each status and tab', () => {
    expect(statusLabel('active')).toBe('On sale')
    expect(statusLabel('draft')).toBe('Draft')
    expect(tabLabel('active', { active: 7, draft: 1, archived: 2 })).toBe('On sale · 7')
    expect(tabLabel('draft', { active: 7, draft: 1, archived: 2 })).toBe('Drafts · 1')
    expect(tabLabel('archived', null)).toBe('Archived')
  })

  it('chips a product on sale with its deadline, and once ordering has closed', () => {
    expect(productChip(product({ status: 'active' }), NOW)).toEqual({ label: 'On sale', tone: 'good' })
    expect(productChip(product({ status: 'active', orderBy: '2026-12-05' }), NOW)).toEqual({ label: 'Order by Dec 5', tone: 'warn' })
    expect(productChip(product({ status: 'active', orderBy: '2026-11-01', orderingClosed: true }), NOW)).toEqual({ label: 'Ordering closed', tone: 'warn' })
    expect(productChip(product({ status: 'draft', orderBy: '2026-12-05' }), NOW).label).toBe('Draft')
    expect(productChip(product({ status: 'archived' }), NOW).label).toBe('Archived')
  })

  it('offers only the moves the server allows', () => {
    expect(statusMoves('draft').map((m) => m.to)).toEqual(['active', 'archived'])
    expect(statusMoves('active').map((m) => m.to)).toEqual(['draft', 'archived'])
    expect(statusMoves('archived').map((m) => [m.to, m.label])).toEqual([['draft', 'Restore to drafts']])
    expect(statusMoves('active').every((m) => m.confirm)).toBe(true)
    expect(statusMoves('draft').find((m) => m.to === 'active')?.confirm).toBe(false)
  })

  it('says what happened', () => {
    expect(statusChangedMessage('Polo', 'draft', 'active')).toBe('Polo is on sale')
    expect(statusChangedMessage('Polo', 'active', 'draft')).toBe('Polo is off sale, saved as a draft')
    expect(statusChangedMessage('Polo', 'archived', 'draft')).toBe('Polo is back in drafts')
    expect(statusChangedMessage('Polo', 'active', 'archived')).toBe('Polo is archived')
  })
})

describe('prices', () => {
  it('labels a price, a range and none', () => {
    expect(priceLabel(1800)).toBe('$18.00')
    expect(priceLabel(null)).toBe('No price')
    expect(priceRangeLabel({ minCents: 2400, maxCents: 2700 })).toBe('$24.00 to $27.00')
    expect(priceRangeLabel({ minCents: 1200, maxCents: 1200 })).toBe('$12.00')
    expect(priceRangeLabel(null)).toBe('No price')
    expect(productPriceLabel(product({ priceRange: null, priceCents: null }))).toBe('No price')
    expect(productPriceLabel(product({ priceRange: null, priceCents: 900 }))).toBe('$9.00')
  })

  it('sums up sizes and photos', () => {
    expect(productFacts(product())).toBe('One size · no photo')
    const p = sized(['Youth S', 'Youth M', 'Youth L'], [{}, {}, { hidden: true }])
    expect(productFacts({ ...p, images: [{ imageId: 'i', url: '', thumbUrl: '', alt: null, sortOrder: 0 }] })).toBe('3 sizes, 1 hidden · 1 photo')
  })
})

describe('stock', () => {
  it('labels and tones a count', () => {
    expect(stockLabel(null)).toBe('Not counted')
    expect(stockLabel(0)).toBe('Sold out')
    expect(stockLabel(3)).toBe('3 left')
    expect([null, 0, 1, 3, 4].map(stockTone)).toEqual(['none', 'out', 'low', 'low', 'ok'])
  })

  it('summarises a one-size product', () => {
    expect(productStockSummary(product())).toEqual({ chips: [], more: 0, text: 'Not counted' })
    expect(productStockSummary(product({ variants: [variant({ stockQty: 64 })] })).text).toBe('64 in stock')
    expect(productStockSummary(product({ variants: [variant({ stockQty: 0 })] })).chips).toEqual([{ label: 'Sold out', tone: 'out' }])
    expect(productStockSummary(product({ variants: [variant({ stockQty: 2 })] })).chips).toEqual([{ label: '2 left', tone: 'low' }])
  })

  it('calls out sold-out sizes first, then low ones, ignoring hidden sizes', () => {
    const p = sized(['Youth S', 'Youth M', 'Youth L', 'Adult S'], [{ stockQty: 9 }, { stockQty: 3 }, { stockQty: 0 }, { stockQty: 0, hidden: true }])
    expect(productStockSummary(p)).toEqual({
      chips: [{ label: 'Youth L sold out', tone: 'out' }, { label: 'Youth M · 3', tone: 'low' }],
      more: 0,
      text: null,
    })
  })

  it('caps the chips and counts the rest', () => {
    const p = sized(['A', 'B', 'C', 'D', 'E'], [{ stockQty: 0 }, { stockQty: 0 }, { stockQty: 1 }, { stockQty: 2 }, { stockQty: 3 }])
    const s = productStockSummary(p)
    expect(s.chips.map((c) => c.label)).toEqual(['A sold out', 'B sold out', 'C · 1'])
    expect(s.more).toBe(2)
  })

  it('totals sizes when nothing is low, saying how many aren’t counted', () => {
    expect(productStockSummary(sized(['S', 'M'], [{ stockQty: 10 }, { stockQty: 12 }])).text).toBe('22 in stock')
    expect(productStockSummary(sized(['S', 'M', 'L'], [{ stockQty: 10 }, {}, {}])).text).toBe('10 in stock · 2 not counted')
    expect(productStockSummary(sized(['S'], [{ hidden: true }])).text).toBe('—')
  })

  const row = (over: Partial<StockRow> = {}): StockRow => ({
    variantId: 'v', productId: 'p', productName: 'Polo shirt, navy', productStatus: 'active', hasSizes: true,
    label: 'Youth M', stockQty: 3, hidden: false, thumbUrl: null, ...over,
  })

  it('names, filters and counts stock rows', () => {
    expect(stockRowName(row())).toBe('Polo shirt, navy · Youth M')
    expect(stockRowName(row({ hasSizes: false, productName: 'School tie', label: 'One size' }))).toBe('School tie')
    expect(stockNeedsAttention(row({ stockQty: 0 }))).toBe(true)
    expect(stockNeedsAttention(row({ stockQty: 0, hidden: true }))).toBe(false)
    expect(stockNeedsAttention(row({ stockQty: null }))).toBe(false)
    const rows = [row(), row({ variantId: 'b', label: 'Youth L', stockQty: 0 }), row({ variantId: 'c', productName: 'Tie', hasSizes: false, stockQty: 31 }), row({ variantId: 'd', productStatus: 'draft', stockQty: 0 })]
    expect(filterStockRows(rows, { q: 'polo youth' }).map((r) => r.variantId)).toEqual(['v', 'b', 'd'])
    expect(filterStockRows(rows, { q: 'TIE' }).map((r) => r.variantId)).toEqual(['c'])
    expect(filterStockRows(rows, { attention: true }).map((r) => r.variantId)).toEqual(['v', 'b', 'd'])
    // As the summary counts them: visible sizes of products on sale.
    expect(stockCounts(rows)).toEqual({ low: 1, soldOut: 1 })
  })
})

describe('stock adjustments', () => {
  it('reads whole numbers with either minus sign', () => {
    expect(parseWholeNumber('20')).toBe(20)
    expect(parseWholeNumber('+5')).toBe(5)
    expect(parseWholeNumber('-2')).toBe(-2)
    expect(parseWholeNumber('−2')).toBe(-2)
    expect(parseWholeNumber('2.5')).toBeNull()
    expect(parseWholeNumber('')).toBeNull()
  })

  it('adds and removes, refusing to go below zero in the server’s words', () => {
    const add = (q: string) => ({ ...newAdjustDraft('add'), quantityText: q })
    expect(adjustProblem(add('20'), 3)).toBeNull()
    expect(adjustResult(add('20'), 3)).toBe(23)
    expect(adjustProblem(add('-3'), 3)).toBeNull()
    expect(adjustProblem(add('-4'), 3)).toBe('That would take it below zero. It has 3.')
    expect(adjustResult(add('-4'), 3)).toBeUndefined()
    expect(adjustProblem(add('0'), 3)).not.toBeNull()
    // A size that isn't counted starts counting from 0.
    expect(adjustResult(add('12'), null)).toBe(12)
    expect(adjustProblem(add('-1'), null)).toBe('That would take it below zero. It has 0.')
  })

  it('sets after a count, from 0 to 100,000', () => {
    const set = (q: string) => ({ ...newAdjustDraft('set'), quantityText: q })
    expect(adjustProblem(set('0'), 5)).toBeNull()
    expect(adjustResult(set('0'), 5)).toBe(0)
    expect(adjustProblem(set('100001'), 5)).not.toBeNull()
    expect(adjustProblem(set('-1'), 5)).not.toBeNull()
  })

  it('stops counting, only a size that is counted', () => {
    expect(adjustProblem(newAdjustDraft('untrack'), 4)).toBeNull()
    expect(adjustResult(newAdjustDraft('untrack'), 4)).toBeNull()
    expect(adjustProblem(newAdjustDraft('untrack'), null)).not.toBeNull()
  })

  it('defaults the reason to the mode, limits the note and builds the body', () => {
    expect(newAdjustDraft('add').reason).toBe('delivery')
    expect(newAdjustDraft('set').reason).toBe('count')
    expect(newAdjustDraft('untrack').reason).toBe('correction')
    expect(adjustProblem({ ...newAdjustDraft('add'), quantityText: '1', note: 'x'.repeat(201) }, 0)).toBe('Keep the note to 200 characters.')
    expect(adjustInput('v1', { mode: 'add', quantityText: '−2', reason: 'correction', note: '  two missing ' })).toEqual({
      variantId: 'v1', mode: 'add', quantity: -2, reason: 'correction', note: 'two missing',
    })
    expect(adjustInput('v1', { mode: 'untrack', quantityText: '5', reason: 'correction', note: '' })).toEqual({ variantId: 'v1', mode: 'untrack', reason: 'correction' })
  })

  it('words a movement', () => {
    expect(movementChange({ delta: 20, resultingQty: 23 })).toBe('+20, now 23')
    expect(movementChange({ delta: -2, resultingQty: 3 })).toBe('−2, now 3')
    expect(movementChange({ delta: 0, resultingQty: 15 })).toBe('Counting from 15')
    expect(movementChange({ delta: 0, resultingQty: null })).toBe('Stopped counting')
    expect(movementReasonLabel('delivery')).toBe('Delivery')
    expect(movementReasonLabel('something-new')).toBe('something-new')
  })
})

describe('options: reading any answer', () => {
  it('reads an answer from before slice 6 with sizes as one option "Size" made of its labels, in order', () => {
    const p = sized(['Youth M', 'Youth S'], [{ sortOrder: 2 }, { sortOrder: 1 }])
    const { options, variants } = normalizeOptions(p)
    expect(options).toEqual([{ name: 'Size', values: ['Youth S', 'Youth M'] }])
    expect(variants.map((v) => v.optionValues)).toEqual([['Youth M'], ['Youth S']])
    expect(hasOptions(p)).toBe(true)
  })

  it('reads a product without options as none, its one variant with no values', () => {
    expect(normalizeOptions(product())).toEqual({ options: [], variants: [expect.objectContaining({ optionValues: [] })] })
    expect(hasOptions(product())).toBe(false)
    expect(hasOptions(product({ options: [] }))).toBe(false)
  })

  it('keeps the options sent, and fills a variant’s values from its label when they are missing', () => {
    const p = product({
      hasSizes: true,
      options: [{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['Navy'] }],
      variants: [variant({ variantId: 'a', label: 'S / Navy', optionValues: ['S', 'Navy'] }), variant({ variantId: 'b', label: 'M / Navy' })],
    })
    const { options, variants } = normalizeOptions(p)
    expect(options.map((o) => o.name)).toEqual(['Size', 'Colour'])
    expect(variants.map((v) => v.optionValues)).toEqual([['S', 'Navy'], ['M', 'Navy']])
  })

  it('keeps values as they were sent, even when they are no longer a combination', () => {
    const p = product({
      hasSizes: true,
      options: [{ name: 'Size', values: ['S'] }],
      variants: [variant({ variantId: 'a', label: 'S', optionValues: ['S'] }), variant({ variantId: 'gone', label: 'XS', optionValues: [], hidden: true })],
    })
    expect(normalizeOptions(p).variants.map((v) => v.optionValues)).toEqual([['S'], []])
  })

  it('joins values into a label', () => {
    expect(combinationLabel(['Youth M', ' Navy '])).toBe('Youth M / Navy')
    expect(combinationLabel(['Youth M'])).toBe('Youth M')
  })

  it('words what a product comes in', () => {
    expect(variantWords([{ name: 'Size', values: [] }])).toEqual({ one: 'size', many: 'sizes' })
    expect(variantWords([{ name: 'Colour', values: [] }])).toEqual({ one: 'colour', many: 'colours' })
    expect(variantWords([{ name: 'Size', values: [] }, { name: 'Colour', values: [] }])).toEqual({ one: 'combination', many: 'combinations' })
    expect(pluralWord('class')).toBe('classes')
    expect(pluralWord('activity')).toBe('activities')
    expect(pluralWord('day')).toBe('days')
    expect(chooseLabel('Colour')).toBe('Choose a colour')
    expect(chooseLabel('Size')).toBe('Choose a size')
    expect(chooseLabel('Edition')).toBe('Choose an edition')
  })

  it('says "12 combinations" for two options and "3 colours" for one called Colour', () => {
    const two = product({
      hasSizes: true,
      options: [{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['Navy', 'White'] }],
      variants: ['S / Navy', 'S / White', 'M / Navy', 'M / White'].map((label, i) => variant({ variantId: `c${i}`, label, hidden: i === 3 })),
    })
    expect(productFacts(two)).toBe('4 combinations, 1 hidden · no photo')
    const colours = product({ hasSizes: true, options: [{ name: 'Colour', values: ['Navy', 'Red', 'Gold'] }], variants: ['Navy', 'Red', 'Gold'].map((label) => variant({ label })) })
    expect(productFacts(colours)).toBe('3 colours · no photo')
    expect(COMMON_COLOURS).toContain('Navy')
  })
})

describe('stock by combination', () => {
  const row = (over: Partial<StockRow> = {}): StockRow => ({
    variantId: 'v', productId: 'polo', productName: 'Polo', productStatus: 'active', hasSizes: true,
    label: 'Youth M / Navy', optionValues: ['Youth M', 'Navy'], stockQty: 3, hidden: false, thumbUrl: null, ...over,
  })

  it('names a combination by its label, and narrows to one product', () => {
    expect(stockRowName(row())).toBe('Polo · Youth M / Navy')
    const rows = [row(), row({ variantId: 'w', label: 'Youth M / White' }), row({ variantId: 't', productId: 'tie', productName: 'Tie', hasSizes: false, label: 'One size' })]
    expect(filterStockRows(rows, { productId: 'polo' }).map((r) => r.variantId)).toEqual(['v', 'w'])
    expect(filterStockRows(rows, { q: 'white' }).map((r) => r.variantId)).toEqual(['w'])
    expect(filterStockRows(rows, { productId: null }).length).toBe(3)
    expect(stockProducts(rows)).toEqual([{ productId: 'polo', name: 'Polo', count: 2 }, { productId: 'tie', name: 'Tie', count: 1 }])
  })
})

describe('who can buy it', () => {
  it('reads the product’s grades and limit into the draft, with a limit of 1 per student ready to tick', () => {
    const d = detailsDraftFrom(product())
    expect(d).toMatchObject({ gradesOn: false, grades: [], limitOn: false, limitQtyText: '1', limitPer: 'student' })
    const limited = detailsDraftFrom(product({ grades: ['3', '1', '2'], limitQty: 2, limitPer: 'family' }))
    expect(limited).toMatchObject({ gradesOn: true, grades: ['1', '2', '3'], limitOn: true, limitQtyText: '2', limitPer: 'family' })
  })

  it('ticks and unticks a grade, in school order', () => {
    expect(toggleGrade(['3'], '1')).toEqual(['1', '3'])
    expect(toggleGrade(['1', '3'], 'Grade 1')).toEqual(['3'])
    expect(toggleGrade(['SK'], 'JK')).toEqual(['JK', 'SK'])
  })

  it('checks a grade is chosen and the limit is 1 to 99', () => {
    const d = detailsDraftFrom(product())
    expect(detailsProblems({ ...d, gradesOn: true }).grades).toBe('Choose at least one grade, or untick “Only for certain grades”.')
    expect(detailsProblems({ ...d, gradesOn: true, grades: ['5'] }).grades).toBeUndefined()
    expect(detailsProblems({ ...d, limitOn: true, limitQtyText: '0' }).limitQtyText).toBe('Enter a number from 1 to 99.')
    expect(detailsProblems({ ...d, limitOn: true, limitQtyText: '100' }).limitQtyText).toBeDefined()
    expect(detailsProblems({ ...d, limitOn: true, limitQtyText: '2' }).limitQtyText).toBeUndefined()
    // Unticked, what's typed doesn't matter.
    expect(detailsProblems({ ...d, limitOn: false, limitQtyText: 'x' }).limitQtyText).toBeUndefined()
  })

  it('sends the grades when they change, and the limit whole (both or neither)', () => {
    const p = product()
    const d = detailsDraftFrom(p)
    expect(detailsPatch({ ...d, gradesOn: true, grades: ['2', '1'] }, p)).toEqual({ grades: ['1', '2'] })
    expect(detailsPatch({ ...d, limitOn: true, limitQtyText: '1', limitPer: 'student' }, p)).toEqual({ limitQty: 1, limitPer: 'student' })
    const limited = product({ grades: ['1'], limitQty: 1, limitPer: 'student' })
    const ld = detailsDraftFrom(limited)
    expect(detailsPatch(ld, limited)).toEqual({})
    expect(detailsPatch({ ...ld, limitPer: 'family' }, limited)).toEqual({ limitQty: 1, limitPer: 'family' })
    expect(detailsPatch({ ...ld, limitOn: false }, limited)).toEqual({ limitQty: null, limitPer: null })
    expect(detailsPatch({ ...ld, gradesOn: false }, limited)).toEqual({ grades: [] })
    // An answer from before slice 6 has none of them: nothing to send.
    expect(detailsPatch(detailsDraftFrom(product()), product())).toEqual({})
  })

  it('knows when who can buy it changed', () => {
    const p = product({ grades: ['1'], limitQty: 1, limitPer: 'student' })
    const d = detailsDraftFrom(p)
    expect(detailsDirty(d, p)).toBe(false)
    expect(detailsDirty({ ...d, grades: ['1', '2'] }, p)).toBe(true)
    expect(detailsDirty({ ...d, limitQtyText: '01' }, p)).toBe(false)
    expect(detailsDirty({ ...d, limitPer: 'family' }, p)).toBe(true)
    const none = product()
    // Ticking with nothing chosen is a change; unticking again isn't.
    expect(detailsDirty({ ...detailsDraftFrom(none), gradesOn: true }, none)).toBe(true)
    expect(detailsDirty({ ...detailsDraftFrom(none), limitQtyText: '7' }, none)).toBe(false)
  })

  it('works out the grades and limit a draft saves', () => {
    expect(draftLimits({ gradesOn: false, grades: ['1'], limitOn: true, limitQtyText: '3', limitPer: 'family' })).toEqual({ grades: [], limitQty: 3, limitPer: 'family' })
    expect(draftLimits({ gradesOn: true, grades: ['2', '1'], limitOn: true, limitQtyText: 'x', limitPer: 'family' })).toEqual({ grades: ['1', '2'], limitQty: null, limitPer: null })
  })

  it('says what families will see', () => {
    const d = detailsDraftFrom(product())
    expect(whoCanBuyNote({ ...d, gradesOn: true, grades: ['1', '2', '3'], limitOn: true }, 'anyone')).toBe(
      'Families see “For Grades 1 to 3 · 1 per student” under the price. Only signed-in families can order it, and they say which child each one is for.',
    )
    expect(whoCanBuyNote(d, 'anyone')).toBe('Anyone with the shop’s link can order it.')
    expect(whoCanBuyNote({ ...d, whoCanOrder: 'families' }, 'anyone')).toBe('Only signed-in families can order it. Guests see “Sign in to order”.')
    expect(whoCanBuyNote(d, null)).toBe('It follows your shop’s setting for who can order.')
  })

  it('puts a refused grade or limit beside it', () => {
    expect(errorPlace("Choose from your school's grades.")).toBe('grades')
    expect(errorPlace('Choose how many, and whether it is per student or per family.')).toBe('limitQtyText')
    expect(errorPlace('Choose a limit from 1 to 99.')).toBe('limitQtyText')
    expect(errorPlace('Choose per student or per family.')).toBe('limitQtyText')
    expect(errorPlace('Something went wrong', { field: 'limitPer' })).toBe('limitQtyText')
    expect(errorPlace('Something went wrong', { field: 'options' })).toBe('sizes')
    expect(errorPlace('You have two options called Colour.')).toBe('sizes')
  })
})

describe('product details', () => {
  it('checks each field as the server does', () => {
    const d = detailsDraftFrom(product())
    expect(detailsProblems(d)).toEqual({})
    expect(detailsProblems({ ...d, name: '  ' }).name).toBe('Give it a name.')
    expect(detailsProblems({ ...d, name: 'x'.repeat(121) }).name).toBe('Keep the name to 120 characters.')
    expect(detailsProblems({ ...d, priceText: '0.49' }).priceText).toBe(PRICE_PROBLEM)
    expect(detailsProblems({ ...d, priceText: '10000.01' }).priceText).toBe(PRICE_PROBLEM)
    expect(detailsProblems({ ...d, priceText: '10,000' }).priceText).toBeUndefined()
    expect(detailsProblems({ ...d, priceText: '' }).priceText).toBeUndefined()
    expect(detailsProblems({ ...d, maxPerOrderText: '0' }).maxPerOrderText).toBe('Enter a number from 1 to 99.')
    expect(detailsProblems({ ...d, maxPerOrderText: '100' }).maxPerOrderText).toBeDefined()
    expect(detailsProblems({ ...d, maxPerOrderText: '' }).maxPerOrderText).toBeDefined()
    expect(detailsProblems({ ...d, orderBy: '2026-02-30' }).orderBy).toBeDefined()
    expect(detailsProblems({ ...d, description: 'x'.repeat(2001) }).description).toBeDefined()
    expect(detailsProblems({ ...d, availabilityNote: 'x'.repeat(201) }).availabilityNote).toBeDefined()
    expect(productNameProblem('Polo')).toBeNull()
  })

  it('sends only what changed, empty text as null', () => {
    const p = product({ description: 'Navy', categoryId: 'c1', availabilityNote: 'Soon' })
    const d = detailsDraftFrom(p)
    expect(detailsPatch(d, p)).toEqual({})
    expect(detailsPatch({ ...d, name: ' Gym shorts, navy ', priceText: '20', description: ' ', categoryId: '', maxPerOrderText: '4', orderBy: '2026-12-05', availabilityNote: '' }, p)).toEqual({
      name: 'Gym shorts, navy',
      priceCents: 2000,
      description: null,
      categoryId: null,
      maxPerOrder: 4,
      orderBy: '2026-12-05',
      availabilityNote: null,
    })
    expect(detailsPatch({ ...d, priceText: '' }, p)).toEqual({ priceCents: null })
    expect(detailsPatch({ ...d, taxRateId: 't1', whoCanOrder: 'families' }, p)).toEqual({ taxRateId: 't1', whoCanOrder: 'families' })
  })

  it('knows when the details changed', () => {
    const p = product()
    const d = detailsDraftFrom(p)
    expect(detailsDirty(d, p)).toBe(false)
    expect(detailsDirty({ ...d, priceText: '18' }, p)).toBe(false)
    expect(detailsDirty({ ...d, name: 'Gym shorts ' }, p)).toBe(false)
    expect(detailsDirty({ ...d, priceText: '18.0x' }, p)).toBe(true)
    expect(detailsDirty({ ...d, description: 'Navy' }, p)).toBe(true)
  })

  it('puts a refused save beside what it concerns', () => {
    expect(errorPlace(PRICE_PROBLEM)).toBe('priceText')
    expect(errorPlace(SALE_PROBLEMS.price)).toBe('priceText')
    expect(errorPlace('You have two sizes called Youth M.')).toBe('sizes')
    expect(errorPlace(SALE_PROBLEMS.visibleSize)).toBe('sizes')
    expect(errorPlace(SALE_PROBLEMS.payment)).toBeNull()
    expect(errorPlace('That category isn’t one of yours.')).toBe('categoryId')
    expect(errorPlace('Choose one of your tax rates.')).toBe('taxRateId')
    expect(errorPlace('Keep the name to 120 characters.')).toBe('name')
    expect(errorPlace('Something went wrong', { field: 'maxPerOrder' })).toBe('maxPerOrderText')
    expect(errorPlace('Something went wrong')).toBeNull()
  })
})

describe('before it can go on sale', () => {
  it('ticks what the product has and lists what it needs, in the server’s order', () => {
    const list = saleChecklist([SALE_PROBLEMS.price, SALE_PROBLEMS.payment])
    expect(list.map((i) => [i.key, i.done])).toEqual([
      ['name', true], ['price', false], ['sizeNames', true], ['visibleSize', true], ['payment', false],
    ])
    expect(saleChecklist([]).every((i) => i.done)).toBe(true)
  })

  it('matches the sentences whatever the apostrophe, and keeps ones it doesn’t know', () => {
    const list = saleChecklist(['It needs at least one size that isn’t hidden.', 'Something new is missing.'])
    expect(list.find((i) => i.key === 'visibleSize')?.done).toBe(false)
    expect(list.at(-1)).toEqual({ key: 'other-0', label: 'Something new is missing.', done: false })
  })

  it('suggests a photo and a description', () => {
    expect(worthAdding(0, '').map((i) => i.done)).toEqual([false, false])
    expect(worthAdding(2, 'Runs small').map((i) => i.done)).toEqual([true, true])
  })
})

describe('tax and who can order', () => {
  const rates = [{ taxRateId: 't1', name: 'GST', rateMilli: 5000 }, { taxRateId: 't2', name: 'HST', rateMilli: 13000 }]

  it('offers no tax and the live rates', () => {
    expect(productTaxChoices(rates, null, null).map((c) => c.label)).toEqual(['No tax', 'GST 5%', 'HST 13%'])
  })

  it('keeps a removed rate only where it is already chosen', () => {
    const choices = productTaxChoices(rates, 't9', { name: 'PST', rateMilli: 7000, archived: true })
    expect(choices.map((c) => c.label)).toEqual(['No tax', 'GST 5%', 'HST 13%', 'PST 7% (removed)'])
  })

  it('shows the product’s own rate when the shop’s rates didn’t load', () => {
    expect(productTaxChoices(null, 't1', { name: 'GST', rateMilli: 5000, archived: false }).map((c) => c.label)).toEqual(['No tax', 'GST 5%'])
    expect(productTaxChoices(null, 't9', { name: 'PST', rateMilli: 7000, archived: true }).map((c) => c.label)).toEqual(['No tax', 'PST 7% (removed)'])
    expect(productTaxChoices(null, null, null).map((c) => c.label)).toEqual(['No tax'])
  })

  it('names the shop’s own setting', () => {
    expect(productWhoChoices('anyone').map((c) => c.label)).toEqual(['Same as the shop (anyone with the link)', 'Signed-in families only'])
    expect(productWhoChoices(null)[0].label).toBe('Same as the shop')
  })
})

describe('photos', () => {
  it('takes JPEG, PNG or WebP up to 8 MB, in the server’s words', () => {
    expect(photoFileProblem({ type: 'image/jpeg', size: 1000 })).toBeNull()
    expect(photoFileProblem({ type: 'image/heic', size: 1000 })).toBe(PHOTO_TYPE)
    expect(photoFileProblem({ type: 'image/png', size: 8 * 1024 * 1024 + 1 })).toBe(PHOTO_TOO_BIG)
    // Some browsers leave the type empty: go by the name.
    expect(photoFileProblem({ type: '', size: 10, name: 'polo.WEBP' })).toBeNull()
    expect(photoFileProblem({ type: '', size: 10, name: 'notes.pdf' })).toBe(PHOTO_TYPE)
  })

  it('turns away what won’t fit in six', () => {
    const f = (name: string, type = 'image/jpeg') => ({ name, type, size: 100 })
    const plan = planPhotoUploads([f('a'), f('b', 'text/plain'), f('c'), f('d')], 4)
    expect(plan.accepted.map((x) => x.name)).toEqual(['a', 'c'])
    expect(plan.refused.map((r) => [r.file.name, r.message])).toEqual([['b', PHOTO_TYPE], ['d', PHOTO_LIMIT]])
  })

  it('limits the description of a photo and sizes files', () => {
    expect(altProblem('x'.repeat(160))).toBeNull()
    expect(altProblem('x'.repeat(161))).toBe('Keep it to 160 characters.')
    expect(fileSizeLabel(4.2 * 1024 * 1024)).toBe('4.2 MB')
    expect(fileSizeLabel(820 * 1024)).toBe('820 KB')
  })
})

describe('reordering', () => {
  it('moves an item up or down, and not past the ends', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c'])
  })

  it('moves a product past its neighbour in the same tab, leaving the others where they are', () => {
    const all = [{ id: 'a', s: 'active' }, { id: 'x', s: 'draft' }, { id: 'b', s: 'active' }, { id: 'c', s: 'active' }]
    const onSale = (t: { s: string }) => t.s === 'active'
    expect(moveWithinGroup(all, (t) => t.id, 'b', -1, onSale)?.map((t) => t.id)).toEqual(['b', 'x', 'a', 'c'])
    expect(moveWithinGroup(all, (t) => t.id, 'a', -1, onSale)).toBeNull()
    expect(moveWithinGroup(all, (t) => t.id, 'c', 1, onSale)).toBeNull()
  })
})

describe('categories and search', () => {
  const cats = [{ categoryId: 'c1', name: 'Uniforms' }, { categoryId: 'c2', name: 'Spirit wear' }]

  it('checks a category name as the server does', () => {
    expect(categoryNameProblem('', cats)).toBe('Give the category a name.')
    expect(categoryNameProblem('x'.repeat(41), cats)).toBe('Keep the name to 40 characters.')
    expect(categoryNameProblem(' uniforms ', cats)).toBe('You already have a category called Uniforms')
    expect(categoryNameProblem('Uniforms', cats, 'c1')).toBeNull()
    expect(findCategoryByName(cats, 'SPIRIT WEAR')?.categoryId).toBe('c2')
  })

  it('finds products by name, category or size', () => {
    const p = { ...sized(['Youth M']), name: 'Polo shirt, navy', categoryName: 'Uniforms' }
    expect(productMatches(p, '')).toBe(true)
    expect(productMatches(p, 'polo uniforms')).toBe(true)
    expect(productMatches(p, 'youth m')).toBe(true)
    expect(productMatches(p, 'hoodie')).toBe(false)
  })
})

describe('shop settings', () => {
  it('reads the addresses typed, lower-cased and once each', () => {
    expect(parseEmailList('Uniforms@School.ca, office@school.ca\nuniforms@school.ca')).toEqual({ emails: ['uniforms@school.ca', 'office@school.ca'], bad: null })
    expect(parseEmailList('a@b.ca; nope').bad).toBe('nope')
    expect(parseEmailList('  ').emails).toEqual([])
  })

  it('checks the settings as the server does', () => {
    const d = settingsDraftFrom(settings())
    expect(settingsProblems(d)).toEqual({})
    expect(settingsProblems({ ...d, offerPickup: false, offerSendHome: false }).offerPickup).toBe(GET_ORDER_PROBLEM)
    expect(settingsProblems({ ...d, holdDaysText: '0' }).holdDaysText).toBeDefined()
    expect(settingsProblems({ ...d, holdDaysText: '61' }).holdDaysText).toBeDefined()
    expect(settingsProblems({ ...d, name: 'x'.repeat(81) }).name).toBeDefined()
    expect(settingsProblems({ ...d, intro: 'x'.repeat(1001) }).intro).toBeDefined()
    expect(settingsProblems({ ...d, emailsText: 'a@b.ca, uniforms@' }).emailsText).toBe('“uniforms@” isn’t an email address.')
    expect(settingsProblems({ ...d, emailsText: Array.from({ length: 11 }, (_, i) => `a${i}@b.ca`).join(',') }).emailsText).toBe('Add up to 10 addresses.')
  })

  it('sends only what changed', () => {
    const s = settings({ notifyExtraEmails: ['a@b.ca'] })
    const d = settingsDraftFrom(s)
    expect(settingsPatch(d, s)).toEqual({})
    expect(settingsDirty(d, s)).toBe(false)
    const changed = { ...d, name: ' Maple Grove Spirit Shop ', holdDaysText: '10', emailsText: 'A@b.ca, c@d.ca', taxMode: 'included' as const, offerSendHome: false }
    expect(settingsPatch(changed, s)).toEqual({ name: 'Maple Grove Spirit Shop', holdDays: 10, notifyExtraEmails: ['a@b.ca', 'c@d.ca'], taxMode: 'included', offerSendHome: false })
    expect(settingsDirty(changed, s)).toBe(true)
    expect(settingsDirty({ ...d, emailsText: 'a@b.ca,' }, s)).toBe(false)
    expect(settingsDirty({ ...d, emailsText: 'a@' }, s)).toBe(true)
    const named = settings({ name: 'Old' })
    expect(settingsPatch({ ...settingsDraftFrom(named), name: '' }, named)).toEqual({ name: null })
  })

  it('puts a refused save beside what it concerns', () => {
    expect(settingsErrorPlace(GET_ORDER_PROBLEM)).toBe('offerPickup')
    expect(settingsErrorPlace('“uniforms@” isn’t a valid email address')).toBe('emailsText')
    expect(settingsErrorPlace('Hold days must be from 1 to 60')).toBe('holdDaysText')
    expect(settingsErrorPlace('Keep the name to 80 characters')).toBe('name')
    expect(settingsErrorPlace('Pickup instructions can be up to 1,000 characters')).toBe('pickupNote')
    expect(settingsErrorPlace('Something went wrong')).toBeNull()
    expect(settingsErrorPlace(NO_WAY_TO_PAY, 'NO_WAY_TO_PAY')).toBe('allowOffline')
    expect(settingsErrorPlace('Keep the closed message to 1,000 characters.')).toBe('closedMessage')
    expect(holdDaysLine(1)).toBe('Unpaid orders are held 1 day.')
  })

  it('edits the closed message with the rest', () => {
    const s = settings({ closedMessage: 'Back in January.' })
    const d = settingsDraftFrom(s)
    expect(d.closedMessage).toBe('Back in January.')
    expect(settingsPatch({ ...d, closedMessage: '  ' }, s)).toEqual({ closedMessage: null })
    expect(settingsDirty({ ...d, closedMessage: 'Back in February.' }, s)).toBe(true)
    expect(settingsProblems({ ...d, closedMessage: 'x'.repeat(1001) }).closedMessage).toBeDefined()
  })
})

describe('opening the shop, and its links', () => {
  it('says why it can’t open, in the server’s words and order', () => {
    expect(openProblems(settings({ productsOnSale: 2 }))).toEqual([])
    expect(openProblems(settings({ productsOnSale: 0, allowOffline: false }))).toEqual([OPEN_PROBLEMS.products, OPEN_PROBLEMS.payment])
    expect(openProblems(settings({ productsOnSale: 3, allowOffline: false, canTakeCards: true }))).toEqual([])
  })

  it('reads a CANT_OPEN refusal', () => {
    expect(cantOpenProblems({ message: OPEN_PROBLEMS.products, data: { problems: [OPEN_PROBLEMS.products, OPEN_PROBLEMS.payment] } })).toEqual([OPEN_PROBLEMS.products, OPEN_PROBLEMS.payment])
    expect(cantOpenProblems({ message: 'It can’t open.', data: null })).toEqual(['It can’t open.'])
    expect(cantOpenProblems({ message: 'It can’t open.', data: { problems: [3, ''] } })).toEqual(['It can’t open.'])
  })

  it('writes links the way people read them', () => {
    expect(linkLabel('https://schoolmule.ca/maple-grove/shop')).toBe('schoolmule.ca/maple-grove/shop')
    expect(linkLabel('http://localhost:3471/maple-grove/shop/')).toBe('localhost:3471/maple-grove/shop')
    expect(productShopPath('/maple-grove/shop', 'p-1')).toBe('/maple-grove/shop/p-1')
    expect(productShopPath('/maple-grove/shop/', 'a b')).toBe('/maple-grove/shop/a%20b')
    expect(NOT_IN_SHOP_YET).toBe('It appears in your shop once it’s on sale.')
  })
})

// ─── Slice 5: the low mark and the banner ────────────────────────────

const stockRow = (over: Partial<StockRow> = {}): StockRow => ({
  variantId: 'v',
  productId: 'p1',
  productName: 'Polo shirt',
  productStatus: 'active',
  hasSizes: true,
  label: 'Youth M',
  stockQty: null,
  hidden: false,
  thumbUrl: null,
  ...over,
})

describe('the school’s low mark', () => {
  it('reads the mark the server sends, or 3', () => {
    expect(lowMark(5)).toBe(5)
    expect(lowMark(1)).toBe(1)
    expect(lowMark(50)).toBe(50)
    for (const bad of [undefined, null, 0, 51, 2.5, Number.NaN]) expect(lowMark(bad as number), String(bad)).toBe(3)
  })

  it('calls a size low from 1 to the mark', () => {
    expect(stockTone(5)).toBe('ok')
    expect(stockToneAt(5, 5)).toBe('low')
    expect(stockToneAt(6, 5)).toBe('ok')
    expect(stockToneAt(0, 5)).toBe('out')
    expect(stockToneAt(null, 5)).toBe('none')
    // One argument: safe to map over.
    expect([4, 5].map(stockTone)).toEqual(['ok', 'ok'])
  })

  it('uses the mark in Products, Stock and the counts', () => {
    const p = sized(['Youth S', 'Youth M'], [{ stockQty: 5 }, { stockQty: 12 }])
    expect(productStockSummary(p).chips).toEqual([])
    expect(productStockSummary(p, 3, 5).chips).toEqual([{ label: 'Youth S · 5', tone: 'low' }])
    expect(productStockSummary(p, 3, 12).chips.map((c) => c.label)).toEqual(['Youth S · 5', 'Youth M · 12'])
    const rows = [stockRow({ variantId: 'a', stockQty: 4 }), stockRow({ variantId: 'b', stockQty: 9 })]
    expect(stockCounts(rows)).toEqual({ low: 0, soldOut: 0 })
    expect(stockCounts(rows, 4)).toEqual({ low: 1, soldOut: 0 })
    expect(stockNeedsAttention(rows[0], 4)).toBe(true)
    expect(filterStockRows(rows, { attention: true, lowAt: 10 }).map((r) => r.variantId)).toEqual(['a', 'b'])
    expect(filterStockRows(rows, { attention: true }).map((r) => r.variantId)).toEqual([])
  })
})

describe('shop settings: the low-stock email', () => {
  it('starts on, at 3, for an answer from before slice 5', () => {
    const d = settingsDraftFrom(settings())
    expect(d.lowStockAlerts).toBe(true)
    expect(d.lowStockAtText).toBe('3')
    expect(lowStockSettings(settings())).toEqual({ alerts: true, at: 3 })
    expect(settingsPatch(d, settings())).toEqual({})
  })

  it('edits the tick and the mark with the rest', () => {
    const s = settings({ lowStockAlerts: true, lowStockAt: 3 })
    const d = settingsDraftFrom(s)
    expect(settingsDirty(d, s)).toBe(false)
    expect(settingsPatch({ ...d, lowStockAlerts: false }, s)).toEqual({ lowStockAlerts: false })
    expect(settingsPatch({ ...d, lowStockAtText: ' 10 ' }, s)).toEqual({ lowStockAt: 10 })
    expect(settingsDirty({ ...d, lowStockAtText: '03' }, s)).toBe(false)
    expect(settingsDirty({ ...d, lowStockAtText: '4' }, s)).toBe(true)
    const off = settings({ lowStockAlerts: false, lowStockAt: 12 })
    expect(settingsDraftFrom(off)).toMatchObject({ lowStockAlerts: false, lowStockAtText: '12' })
  })

  it('takes a mark from 1 to 50, in the server’s words', () => {
    const d = settingsDraftFrom(settings())
    for (const ok of ['1', '50', ' 7 ']) expect(settingsProblems({ ...d, lowStockAtText: ok }).lowStockAtText, ok).toBeUndefined()
    for (const bad of ['0', '51', '', '2.5', 'a few']) expect(settingsProblems({ ...d, lowStockAtText: bad }).lowStockAtText, bad).toBe(LOW_STOCK_AT_PROBLEM)
    expect(LOW_STOCK_AT_PROBLEM).toBe('Choose a number from 1 to 50.')
    expect(settingsErrorPlace(LOW_STOCK_AT_PROBLEM)).toBe('lowStockAtText')
    // The hold days' own sentence still goes to the hold days.
    expect(settingsErrorPlace('Hold days must be from 1 to 60')).toBe('holdDaysText')
  })
})

describe('the banner', () => {
  it('says the shape that works best', () => {
    expect(BANNER_HINT).toBe('A wide picture works best, about 1800 by 600.')
  })

  it('takes the first file chosen, with a photo’s checks', () => {
    const jpeg = { name: 'front.jpg', type: 'image/jpeg', size: 2_000_000 }
    expect(planBannerUpload([jpeg, { name: 'b.png', type: 'image/png', size: 10 }])).toEqual({ file: jpeg, problem: null })
    expect(planBannerUpload([{ name: 'plan.pdf', type: 'application/pdf', size: 10 }])).toEqual({ file: null, problem: PHOTO_TYPE })
    expect(planBannerUpload([{ name: 'big.png', type: 'image/png', size: 9 * 1024 * 1024 }])).toEqual({ file: null, problem: PHOTO_TOO_BIG })
    expect(planBannerUpload([])).toEqual({ file: null, problem: null })
  })
})

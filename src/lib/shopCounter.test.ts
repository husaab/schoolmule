import { describe, expect, it } from 'vitest'
import type { CounterStudent, ShopProduct, ShopQuote, ShopVariant } from '@/services/types/shop'
import {
  BUYER_PROBLEM,
  EMAIL_PROBLEM,
  NOTHING_TO_ORDER,
  SEND_HOME_PROBLEM,
  WHO_PROBLEM,
  addOne,
  amountCents,
  attemptSignature,
  chooseGuardian,
  counterErrorPlace,
  counterOrderBody,
  counterProblems,
  counterProductMatches,
  counterProducts,
  estimateCounterQuote,
  guardianChoices,
  isChosenGuardian,
  isPaidNow,
  itemCount,
  newCounterDraft,
  partPaymentLine,
  payChoices,
  pickStudent,
  placeLabel,
  placedMessage,
  quantityIn,
  setQuantity,
  setWho,
  sizeButtonState,
  sizeMax,
  counterCanAdd,
  type CounterDraft,
} from './shopCounter'
import { PAYMENTS_UNAVAILABLE } from './shopOrders'

const variant = (over: Partial<ShopVariant> = {}): ShopVariant => ({
  variantId: over.variantId ?? `v-${over.label ?? 'one'}`,
  label: 'One size',
  priceCents: null,
  effectivePriceCents: 2400,
  stockQty: null,
  hidden: false,
  sortOrder: 0,
  soldCount: 0,
  ...over,
})

const product = (over: Partial<ShopProduct> = {}): ShopProduct => ({
  productId: 'p1',
  name: 'Polo shirt, navy',
  description: null,
  categoryId: null,
  categoryName: 'Uniform',
  status: 'active',
  priceCents: 2400,
  taxRateId: null,
  tax: null,
  whoCanOrder: 'shop',
  hasSizes: true,
  maxPerOrder: 2,
  orderBy: '2026-09-01',
  orderingClosed: true,
  availabilityNote: null,
  sortOrder: 0,
  images: [{ imageId: 'i1', url: 'big.webp', thumbUrl: 'thumb.webp', alt: null, sortOrder: 0 }],
  variants: [
    variant({ variantId: 'ym', label: 'Youth M', stockQty: 5, sortOrder: 1 }),
    variant({ variantId: 'ys', label: 'Youth S', stockQty: 0, sortOrder: 0 }),
    variant({ variantId: 'yl', label: 'Youth L', stockQty: null, sortOrder: 2, effectivePriceCents: 2700, priceCents: 2700 }),
    variant({ variantId: 'xl', label: 'Youth XL', hidden: true, sortOrder: 3 }),
  ],
  priceRange: { minCents: 2400, maxCents: 2700 },
  soldCount: 0,
  canDelete: false,
  saleProblems: [],
  createdAt: '2026-11-30T12:00:00Z',
  updatedAt: '2026-11-30T12:00:00Z',
  ...over,
})

const noor: CounterStudent = {
  studentId: 's1',
  name: 'Noor Haddad',
  grade: '5',
  guardians: [
    { name: 'Layla Haddad', email: 'layla@example.com' },
    { name: 'Omar Haddad', email: null },
    { name: 'Layla Haddad', email: 'LAYLA@example.com ' },
    { name: '  ', email: 'nobody@example.com' },
  ],
}

const draft = (over: Partial<CounterDraft> = {}): CounterDraft => ({ ...newCounterDraft(), ...over })

describe('what the counter can sell', () => {
  it('sells products on sale and drafts with a price, never archived ones, whatever their order-by date', () => {
    const list = counterProducts([
      product({ productId: 'draft', name: 'Gym shorts', status: 'draft' }),
      product({ productId: 'gone', status: 'archived' }),
      product({ productId: 'free', status: 'draft', variants: [variant({ effectivePriceCents: null })] }),
      product(),
    ])
    // On sale first, then drafts.
    expect(list.map((p) => p.productId)).toEqual(['p1', 'draft'])
    expect(list[1].draft).toBe(true)
  })

  it('offers the sizes that aren’t hidden and have a price, in order, with their stock', () => {
    const [p] = counterProducts([product()])
    expect(p.sizes.map((s) => s.label)).toEqual(['Youth S', 'Youth M', 'Youth L'])
    expect(p.sizes.map((s) => s.stockQty)).toEqual([0, 5, null])
    expect(p.priceLabel).toBe('$24.00 to $27.00')
    expect(p.thumbUrl).toBe('thumb.webp')
  })

  it('finds a product by its name, category or a size', () => {
    const [p] = counterProducts([product()])
    expect(counterProductMatches(p, '')).toBe(true)
    expect(counterProductMatches(p, 'polo navy')).toBe(true)
    expect(counterProductMatches(p, 'uniform')).toBe(true)
    expect(counterProductMatches(p, 'youth l')).toBe(true)
    expect(counterProductMatches(p, 'hoodie')).toBe(false)
  })

  it('says what each size button can do, with the real stock', () => {
    expect(sizeButtonState({ stockQty: 0 }, 0)).toEqual({ canAdd: false, note: 'Sold out', tone: 'out' })
    expect(sizeButtonState({ stockQty: 5 }, 0)).toEqual({ canAdd: true, note: '5 left', tone: null })
    expect(sizeButtonState({ stockQty: 3 }, 1)).toEqual({ canAdd: true, note: '3 left', tone: 'low' })
    expect(sizeButtonState({ stockQty: 5 }, 0, 5).tone).toBe('low')
    expect(sizeButtonState({ stockQty: 2 }, 2)).toEqual({ canAdd: false, note: 'All in the order', tone: 'low' })
    expect(sizeButtonState({ stockQty: null }, 4)).toEqual({ canAdd: true, note: null, tone: null })
    expect(sizeMax({ stockQty: null })).toBe(99)
    expect(sizeMax({ stockQty: 500 })).toBe(99)
  })
})

describe('the order being built', () => {
  const ym = { variantId: 'ym', stockQty: 2 }
  it('adds one a tap, never past the stock and never held to the most-per-order', () => {
    let items = addOne([], ym)
    items = addOne(items, ym)
    expect(items).toEqual([{ variantId: 'ym', quantity: 2 }])
    expect(addOne(items, ym)).toEqual(items)
    const lots = addOne(addOne(addOne([], { variantId: 'yl', stockQty: null }), { variantId: 'yl', stockQty: null }), { variantId: 'yl', stockQty: null })
    expect(quantityIn(lots, 'yl')).toBe(3)
    expect(itemCount([...items, ...lots])).toBe(5)
  })

  it('sets a quantity from the stepper, to the stock at most; 0 takes it out', () => {
    expect(setQuantity([{ variantId: 'ym', quantity: 1 }], ym, 9)).toEqual([{ variantId: 'ym', quantity: 2 }])
    expect(setQuantity([{ variantId: 'ym', quantity: 1 }], ym, 0)).toEqual([])
  })

  it('estimates the totals from the products on the page until the quote answers', () => {
    const products = counterProducts([product({ tax: { name: 'HST', rateMilli: 13000, archived: false } })])
    const q = estimateCounterQuote([{ variantId: 'ym', quantity: 2 }, { variantId: 'yl', quantity: 1 }], products, 'added')
    expect(q.lines.map((l) => [l.name, l.sizeLabel, l.amountCents])).toEqual([
      ['Polo shirt, navy', 'Youth M', 4800],
      ['Polo shirt, navy', 'Youth L', 2700],
    ])
    expect(q.subtotalCents).toBe(7500)
    expect(q.totalCents).toBe(7500 + 975)
    expect(q.canOrder).toBe(true)
    expect(estimateCounterQuote([], products, 'added').canOrder).toBe(false)
  })

  it('keeps the last quote’s problem while the quantity is the one it was for', () => {
    const products = counterProducts([product()])
    const last: ShopQuote = {
      lines: [{ variantId: 'ym', productId: 'p1', name: 'Polo shirt, navy', sizeLabel: 'Youth M', thumbUrl: null, unitPriceCents: 2400, quantity: 3, amountCents: 7200, maxQuantity: 2, problem: { code: 'LIMITED', message: 'Only 2 left.', availableQuantity: 2 } }],
      subtotalCents: 0,
      taxCents: 0,
      taxSummary: [],
      totalCents: 0,
      canOrder: false,
    }
    expect(estimateCounterQuote([{ variantId: 'ym', quantity: 3 }], products, 'added', last).lines[0].problem?.code).toBe('LIMITED')
    expect(estimateCounterQuote([{ variantId: 'ym', quantity: 2 }], products, 'added', last).lines[0].problem).toBeNull()
    // A size the page doesn't know keeps the last quote's line.
    expect(estimateCounterQuote([{ variantId: 'ym', quantity: 3 }], [], 'added', last).lines[0].amountCents).toBe(7200)
  })
})

describe('who it’s for', () => {
  it('offers each guardian with a name once', () => {
    expect(guardianChoices(noor)).toEqual([
      { name: 'Layla Haddad', email: 'layla@example.com' },
      { name: 'Omar Haddad', email: null },
    ])
    expect(guardianChoices(null)).toEqual([])
  })

  it('fills in the first guardian when nobody is typed in yet', () => {
    const d = pickStudent(draft(), noor)
    expect(d).toMatchObject({ who: 'student', name: 'Layla Haddad', email: 'layla@example.com' })
    expect(isChosenGuardian(d, { name: 'Layla Haddad', email: 'layla@example.com' })).toBe(true)
    const other = chooseGuardian(d, { name: 'Omar Haddad', email: null })
    expect(other).toMatchObject({ name: 'Omar Haddad', email: '' })
    // Someone typed already: left as typed.
    expect(pickStudent(draft({ name: 'Grandma Haddad' }), noor).name).toBe('Grandma Haddad')
  })

  it('switching to someone else drops the student, and sent home with them', () => {
    const d = setWho(pickStudent(draft({ handover: 'send_home' }), noor), 'other')
    expect(d.who).toBe('other')
    expect(d.student).toBeNull()
    expect(d.handover).toBe('pickup')
    expect(setWho(d, 'other')).toBe(d)
  })
})

describe('the checks before Place order', () => {
  const ok = { lineCount: 2, totalCents: 6102, canTakeCards: true }

  it('needs something in it and who it’s for, in the spec’s words', () => {
    expect(counterProblems(draft(), { ...ok, lineCount: 0 }).items).toBe(NOTHING_TO_ORDER)
    expect(counterProblems(draft(), ok).who).toBe(WHO_PROBLEM)
    expect(WHO_PROBLEM).toBe('Add who it’s for.')
    expect(counterProblems(draft({ who: 'other' }), ok).who).toBe(WHO_PROBLEM)
    expect(counterProblems(draft({ who: 'other', name: 'Ms Torres' }), ok)).toEqual({})
  })

  it('needs a name for the person paying a student’s order; email and phone are optional', () => {
    expect(counterProblems(draft({ student: noor }), ok).name).toBe(BUYER_PROBLEM)
    expect(counterProblems(pickStudent(draft(), noor), ok)).toEqual({})
    expect(counterProblems(draft({ student: noor, name: 'Layla', email: 'layla@' }), ok).email).toBe(EMAIL_PROBLEM)
    expect(counterProblems(draft({ student: noor, name: 'Layla', phone: '1'.repeat(31) }), ok).phone).toBeDefined()
  })

  it('sends home only an order for a student, and offers a card only when the school takes them', () => {
    expect(counterProblems(draft({ who: 'other', name: 'Ms Torres', handover: 'send_home' }), ok).handover).toBe(SEND_HOME_PROBLEM)
    expect(counterProblems(draft({ who: 'other', name: 'Ms Torres', pay: 'card_link' }), { ...ok, canTakeCards: false }).pay).toBe(PAYMENTS_UNAVAILABLE)
    expect(counterProblems(draft({ who: 'other', name: 'Ms Torres', pay: 'card_link' }), ok).pay).toBeUndefined()
  })

  it('takes cash in full or in part, never more than the total', () => {
    const d = pickStudent(draft(), noor)
    expect(amountCents(d, 6102)).toBe(6102)
    expect(counterProblems({ ...d, amountText: '40' }, ok)).toEqual({})
    expect(partPaymentLine({ ...d, amountText: '40' }, 6102)).toBe('Leaves $21.02 to pay at the office.')
    expect(partPaymentLine(d, 6102)).toBeNull()
    expect(partPaymentLine({ ...d, pay: 'later', amountText: '40' }, 6102)).toBeNull()
    expect(counterProblems({ ...d, amountText: '80' }, ok).amount).toBe('That’s more than the total. It’s $61.02.')
    expect(counterProblems({ ...d, amountText: '0' }, ok).amount).toBe('Enter the amount received.')
    expect(counterProblems({ ...d, amountText: 'lots' }, ok).amount).toBe('Enter the amount received.')
    // Card on their phone and pay later take no amount.
    expect(counterProblems({ ...d, pay: 'later', amountText: '80' }, ok)).toEqual({})
  })
})

describe('the order sent', () => {
  const items = [{ variantId: 'ym', quantity: 2 }, { variantId: 'yl', quantity: 1 }]

  it('for a student: every line is theirs, the guardian buys, taken now, cash in full', () => {
    const body = counterOrderBody(pickStudent(draft({ note: ' Paid in loonies ' }), noor), items, { clientKey: 'k1', expectedTotalCents: 7500 })
    expect(body).toEqual({
      clientKey: 'k1',
      items: [{ variantId: 'ym', quantity: 2, studentId: 's1' }, { variantId: 'yl', quantity: 1, studentId: 's1' }],
      buyer: { name: 'Layla Haddad', email: 'layla@example.com', phone: null },
      student: null,
      handover: 'now',
      payment: { method: 'cash', note: null },
      note: 'Paid in loonies',
      expectedTotalCents: 7500,
    })
  })

  it('for someone else: typed in as who it’s for, no email, a part payment by cheque', () => {
    const d = draft({ who: 'other', name: ' Ms Torres ', handover: 'pickup', pay: 'cheque', amountText: '40.00', payNote: 'Cheque 1043' })
    const body = counterOrderBody(d, items, { clientKey: 'k2', expectedTotalCents: 7500 })
    expect(body.items.every((i) => !('studentId' in i))).toBe(true)
    expect(body.buyer).toEqual({ name: 'Ms Torres', email: null, phone: null })
    expect(body.student).toEqual({ name: 'Ms Torres', grade: null })
    expect(body.payment).toEqual({ method: 'cheque', amountCents: 4000, note: 'Cheque 1043' })
  })

  it('card on their phone and pay later carry only the method', () => {
    expect(counterOrderBody(draft({ who: 'other', name: 'A', pay: 'card_link' }), items, { clientKey: 'k', expectedTotalCents: 1 }).payment).toEqual({ method: 'card_link' })
    expect(counterOrderBody(draft({ who: 'other', name: 'A', pay: 'later' }), items, { clientKey: 'k', expectedTotalCents: 1 }).payment).toEqual({ method: 'later' })
    expect(isPaidNow('other')).toBe(true)
    expect(isPaidNow('later')).toBe(false)
  })

  it('is one attempt until anything in it changes', () => {
    const d = pickStudent(draft(), noor)
    const a = counterOrderBody(d, items, { clientKey: 'k1', expectedTotalCents: 7500 })
    const b = counterOrderBody(d, items, { clientKey: 'k2', expectedTotalCents: 7500 })
    expect(attemptSignature(a)).toBe(attemptSignature(b))
    expect(attemptSignature(counterOrderBody({ ...d, pay: 'later' }, items, { clientKey: 'k1', expectedTotalCents: 7500 }))).not.toBe(attemptSignature(a))
    expect(attemptSignature(counterOrderBody(d, items.slice(1), { clientKey: 'k1', expectedTotalCents: 7500 }))).not.toBe(attemptSignature(a))
  })

  it('puts a refusal’s sentence beside what it’s about', () => {
    expect(counterErrorPlace(WHO_PROBLEM)).toBe('who')
    expect(counterErrorPlace('That doesn’t look like an email address.')).toBe('email')
    expect(counterErrorPlace('Keep the phone number to 30 characters.')).toBe('phone')
    expect(counterErrorPlace('Only an order for a student can be sent home with them.')).toBe('handover')
    expect(counterErrorPlace('That’s more than the total.')).toBe('amount')
    expect(counterErrorPlace('Keep the note to 1,000 characters.')).toBe('note')
    expect(counterErrorPlace('Add the name of the person paying.')).toBe('name')
    expect(counterErrorPlace('Something went wrong')).toBeNull()
  })
})

describe('the words', () => {
  it('offers the five ways to pay, with the hold days', () => {
    const c = payChoices(7)
    expect(c.map((x) => x.label)).toEqual(['Cash', 'Cheque', 'Other', 'Card on their phone', 'Pay later'])
    expect(c[4].hint).toBe('At the office. It’s held for 7 days.')
    expect(payChoices(1)[4].hint).toBe('At the office. It’s held for 1 day.')
  })

  it('says on the button what will be recorded', () => {
    expect(placeLabel({ pay: 'cash', amountText: null }, 6102)).toBe('Place order · $61.02 cash')
    expect(placeLabel({ pay: 'cheque', amountText: '40' }, 6102)).toBe('Place order · $40.00 by cheque')
    expect(placeLabel({ pay: 'other', amountText: null }, 6102)).toBe('Place order · $61.02 paid')
    expect(placeLabel({ pay: 'cash', amountText: '' }, 6102)).toBe('Place order')
    expect(placeLabel({ pay: 'card_link', amountText: null }, 6102)).toBe('Place order and show the code')
    expect(placeLabel({ pay: 'later', amountText: null }, 6102)).toBe('Place order · pay later')
  })

  it('says what happened once it’s placed', () => {
    expect(placedMessage({ orderNumber: 1043, amountPaidCents: 6102 }, { pay: 'cash', handover: 'now' })).toBe('Order #1043 placed. Cash of $61.02 recorded. Everything is handed over.')
    expect(placedMessage({ orderNumber: 1043, amountPaidCents: 0 }, { pay: 'card_link', handover: 'pickup' })).toBe('Order #1043 placed. They can scan the code to pay.')
    expect(placedMessage({ orderNumber: 1043, amountPaidCents: 0 }, { pay: 'later', handover: 'send_home' })).toBe('Order #1043 placed. To pay at the office.')
  })
})

describe('options and limits at the counter (slice 6)', () => {
  const tee = product({
    productId: 'tee',
    name: 'Spirit tee',
    options: [{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['Navy', 'White'] }],
    grades: ['1', '2', '3'],
    limitQty: 1,
    limitPer: 'student',
    limitLine: 'For Grades 1 to 3 · 1 per student',
    variants: [
      variant({ variantId: 'sn', label: 'S / Navy', optionValues: ['S', 'Navy'], stockQty: 2, sortOrder: 0 }),
      variant({ variantId: 'sw', label: 'S / White', optionValues: ['S', 'White'], stockQty: 0, sortOrder: 1 }),
      variant({ variantId: 'mn', label: 'M / Navy', optionValues: ['M', 'Navy'], sortOrder: 2 }),
      variant({ variantId: 'mw', label: 'M / White', optionValues: ['M', 'White'], hidden: true, sortOrder: 3 }),
    ],
  })

  it('carries the options (only values some size here has), each size’s values, and the limit line to show', () => {
    const [p] = counterProducts([tee])
    expect(p.options).toEqual([{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['Navy', 'White'] }])
    expect(p.sizes.map((x) => [x.label, x.optionValues])).toEqual([['S / Navy', ['S', 'Navy']], ['S / White', ['S', 'White']], ['M / Navy', ['M', 'Navy']]])
    expect(p.limitLine).toBe('For Grades 1 to 3 · 1 per student')
    // An answer from before slice 6: one option "Size"; no limit.
    const [old] = counterProducts([product()])
    expect(old.options).toEqual([{ name: 'Size', values: ['Youth S', 'Youth M', 'Youth L'] }])
    expect(old.limitLine).toBeNull()
    expect(counterProducts([product({ hasSizes: false, variants: [variant()] })])[0].options).toEqual([])
  })

  it('finds a combination by a value, and adds one while there’s stock', () => {
    const [p] = counterProducts([tee])
    expect(counterProductMatches(p, 'white')).toBe(true)
    expect(counterCanAdd(p.sizes[0], 1)).toBe(true)
    expect(counterCanAdd(p.sizes[0], 2)).toBe(false)
    expect(counterCanAdd(p.sizes[1], 0)).toBe(false)
  })

  it('prices a combination’s line with its label, never with the grades or the limit', () => {
    const est = estimateCounterQuote([{ variantId: 'sn', quantity: 2 }], counterProducts([tee]), 'added')
    expect(est.lines[0]).toMatchObject({ sizeLabel: 'S / Navy', quantity: 2, problem: null })
    expect(est.canOrder).toBe(true)
  })
})

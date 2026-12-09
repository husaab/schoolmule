// The School Shop, slice 8: discounts. Staff prices (what a staff viewer
// sees and pays), the sibling price (the one line families see), discount
// codes (the office's screen: each code's summary and state words, the
// dialog's draft and checks, the body sent; the storefront's code, kept with
// the cart), and how what came off is shown: per line (the price crossed out
// and why) and in the totals (a Discounts line). Pure, so the web and the
// app share it (shopDiscounts.test.ts). The server prices every order and
// decides; nothing here applies a code or the sibling percent by itself.
//
// Shapes from planning/storefront/shop-slice-8-spec.md section 4. Every new
// field is optional in the types, so an answer from before slice 8 reads as
// "nothing came off".

import { formatCents, parseDollars } from './paymentField'
import { PRICE_MAX_CENTS, countLabel, isRealDate, shortDate, type ChipTone } from './shop'
import type { CartStorage } from './shopCart'
import type {
  DiscountCode,
  DiscountCodeInput,
  DiscountKind,
  DiscountReason,
  DiscountState,
  PublicProduct,
  PublicShop,
  PublicShopViewer,
  PublicVariant,
  QuoteCode,
  QuoteLine,
  ShopQuote,
} from '@/services/types/shop'

// ─── Words ───────────────────────────────────────────────────────────

export const STAFF_PRICE_LABEL = 'Staff price'
/** The chip on a staff member's own order, and where a student's name would go. */
export const STAFF_CHIP = 'Staff'
export const STAFF_ORDERING = 'Ordering as staff'
export const DISCOUNTS_LABEL = 'Discounts'
export const DISCOUNTS_PATH = '/admin-panel/shop/discounts'

/** What a 'families' product says to a staff viewer: they hold the parent view, or they don't. */
export const FAMILIES_SWITCH = 'Switch to your parent view to order this.'
export const FAMILIES_ONLY = 'For families'

/** "−$4.80": what came off, as the totals and lines show it. */
export const minusCents = (cents: number): string => `−${formatCents(Math.abs(cents))}`

// ─── Who is looking ──────────────────────────────────────────────────

/** Signed in with a staff account of this school (an older answer has no `staff`: nobody is). */
export const isStaffViewer = (viewer: Pick<PublicShopViewer, 'staff'> | null | undefined): boolean => viewer?.staff === true

/**
 * A staff member ordering as themselves: nothing asks for a student, and the
 * order says "Staff". A staff member in the parent view (signed in as a
 * parent, children listed) orders as a parent, still at staff prices.
 */
export const ordersAsStaff = (viewer: Pick<PublicShopViewer, 'staff' | 'signedIn' | 'children'> | null | undefined): boolean =>
  isStaffViewer(viewer) && !(viewer?.signedIn && (viewer.children?.length ?? 0) > 0)

/** The sentence a staff viewer sees on a product that needs a child. */
export const familiesNote = (viewer: Pick<PublicShopViewer, 'canSwitchToParent'> | null | undefined): string =>
  viewer?.canSwitchToParent ? FAMILIES_SWITCH : FAMILIES_ONLY

// ─── Staff prices on the storefront ──────────────────────────────────

/** A variant's staff price for this viewer, when it has one lower than the ordinary price; otherwise null. */
export const staffUnitPrice = (v: Pick<PublicVariant, 'priceCents' | 'staffPriceCents'>): number | null =>
  typeof v.staffPriceCents === 'number' && v.staffPriceCents >= 0 && v.staffPriceCents < v.priceCents ? v.staffPriceCents : null

/** What this viewer pays for one: the staff price when there is one, else the ordinary price. */
export const paidUnitPrice = (v: Pick<PublicVariant, 'priceCents' | 'staffPriceCents'>): number => staffUnitPrice(v) ?? v.priceCents

/** A price as shown: the price, and for staff the ordinary one crossed out beside it. */
export interface PriceShown {
  /** "$24.00", "From $38.00", "Staff price $20.00", "Staff price from $18.00". */
  label: string
  /** The ordinary price, crossed out, when the staff price is what's shown; else null. */
  was: string | null
  staff: boolean
}

const rangeOf = (cents: readonly number[]): { minCents: number; maxCents: number } | null =>
  cents.length ? { minCents: Math.min(...cents), maxCents: Math.max(...cents) } : null

const plainRange = (r: { minCents: number; maxCents: number }): string =>
  r.minCents === r.maxCents ? formatCents(r.minCents) : `From ${formatCents(r.minCents)}`

/** "Staff price $20.00", or "Staff price from $18.00" when combinations differ. */
export const staffPriceLabel = (r: { minCents: number; maxCents: number }): string =>
  r.minCents === r.maxCents ? `${STAFF_PRICE_LABEL} ${formatCents(r.minCents)}` : `${STAFF_PRICE_LABEL} from ${formatCents(r.minCents)}`

/**
 * The price for some variants (the one chosen, or those still possible):
 * the ordinary price, or for a staff viewer the staff price with the
 * ordinary one to cross out. A variant without a staff price counts at its
 * ordinary price.
 */
export function priceShown(variants: readonly Pick<PublicVariant, 'priceCents' | 'staffPriceCents'>[]): PriceShown | null {
  const ordinary = rangeOf(variants.map((v) => v.priceCents))
  if (!ordinary) return null
  if (!variants.some((v) => staffUnitPrice(v) !== null)) return { label: plainRange(ordinary), was: null, staff: false }
  const paid = rangeOf(variants.map(paidUnitPrice)) as { minCents: number; maxCents: number }
  return { label: staffPriceLabel(paid), was: plainRange(ordinary).replace(/^From /, ''), staff: true }
}

/** A product card's price: the server's staff range when it sent one (a staff viewer only), else the ordinary range. */
export function cardPrice(p: Pick<PublicProduct, 'priceRange' | 'staffPriceRange' | 'variants'>): PriceShown | null {
  const r = p.staffPriceRange
  if (r && p.priceRange && r.minCents < p.priceRange.minCents) {
    return { label: staffPriceLabel(r), was: formatCents(p.priceRange.minCents), staff: true }
  }
  if (r === undefined && p.variants.some((v) => staffUnitPrice(v) !== null)) return priceShown(p.variants)
  return p.priceRange ? { label: plainRange(p.priceRange), was: null, staff: false } : null
}

// ─── The sibling price ───────────────────────────────────────────────

/**
 * The one line a parent with more than one child sees on the shop's home
 * page (and Shop settings previews): "10% off for your second child, when
 * you order for your children together." With three or more children, every
 * child after the first.
 */
export function siblingLine(percent: number | null | undefined, children = 2): string | null {
  if (typeof percent !== 'number' || percent <= 0) return null
  return children > 2
    ? `${percent}% off for each child after your first, when you order for your children together.`
    : `${percent}% off for your second child, when you order for your children together.`
}

/** Whether the sibling percent could apply to this cart: the shop sent one, and the lines name two or more children. */
export function siblingPossible(shop: Pick<PublicShop, 'siblingPercent'> | null | undefined, items: readonly { studentId?: string | null }[]): boolean {
  if (!shop || typeof shop.siblingPercent !== 'number' || shop.siblingPercent <= 0) return false
  return new Set(items.map((i) => i.studentId).filter((s): s is string => typeof s === 'string')).size >= 2
}

// ─── What came off: a line, and the totals ───────────────────────────

/** What came off one line: its price before, how much, and why. */
export interface LineOff {
  listCents: number
  offCents: number
  label: string | null
}

type LineMoney = Pick<QuoteLine, 'amountCents'> & Partial<Pick<QuoteLine, 'listAmountCents' | 'discountCents' | 'discountLabel'>>

/** What came off a line, or null when nothing did (no list amount, or the same as what is paid). */
export function lineOff(line: LineMoney): LineOff | null {
  const list = line.listAmountCents
  if (typeof list !== 'number' || list <= line.amountCents) return null
  return { listCents: list, offCents: list - line.amountCents, label: line.discountLabel?.trim() || null }
}

/** Under a line: "Sibling 10% · −$4.80". */
export const lineOffText = (off: LineOff): string => [off.label, minusCents(off.offCents)].filter(Boolean).join(' · ')

/** Reasons from lines (an order's lines, when the order sends no reasons of its own): one per label, largest first. */
export function reasonsFromLines(lines: readonly LineMoney[]): DiscountReason[] {
  const by = new Map<string, number>()
  for (const l of lines) {
    const off = lineOff(l)
    if (!off) continue
    const label = off.label ?? 'Discount'
    by.set(label, (by.get(label) ?? 0) + off.offCents)
  }
  return sortReasons([...by].map(([label, cents]) => ({ label, cents })))
}

const sortReasons = (reasons: readonly DiscountReason[]): DiscountReason[] =>
  reasons.filter((r) => r.cents > 0).map((r, i) => ({ r, i })).sort((a, b) => b.r.cents - a.r.cents || a.i - b.i).map(({ r }) => ({ label: r.label, cents: r.cents }))

/**
 * The totals' discount part of some lines (those without a problem): what
 * they would have cost, what came off and why. Null when nothing came off,
 * so a quote without discounts keeps its old shape.
 */
export function discountTotalsOf(lines: readonly LineMoney[]): Pick<ShopQuote, 'listSubtotalCents' | 'discountCents' | 'discounts'> | null {
  const reasons = reasonsFromLines(lines)
  if (reasons.length === 0) return null
  const discountCents = reasons.reduce((s, r) => s + r.cents, 0)
  const listSubtotalCents = lines.reduce((s, l) => s + (lineOff(l)?.listCents ?? l.amountCents), 0)
  return { listSubtotalCents, discountCents, discounts: reasons }
}

/** The Discounts part of some totals, ready to show: the items before, what came off, and each reason. */
export interface DiscountView {
  /** "Items": what the lines would have cost. */
  itemsCents: number
  discountCents: number
  /** One per reason, largest first; [] when only the total is known. */
  reasons: DiscountReason[]
}

/**
 * The Discounts line for a quote, an order or a payment, or null when
 * nothing came off (the totals then look as they always did). `subtotalCents`
 * is after every reduction; the items are it plus what came off unless the
 * list subtotal is sent.
 */
export function discountView(t: { subtotalCents: number; listSubtotalCents?: number | null; discountCents?: number | null; discounts?: readonly DiscountReason[] | null }): DiscountView | null {
  const reasons = sortReasons(t.discounts ?? [])
  const off = typeof t.discountCents === 'number' ? t.discountCents : reasons.reduce((s, r) => s + r.cents, 0)
  if (!(off > 0)) return null
  return { itemsCents: typeof t.listSubtotalCents === 'number' ? t.listSubtotalCents : t.subtotalCents + off, discountCents: off, reasons }
}

/** Whether a reason is worth its own row under Discounts: more than one, or one that isn't simply the total. */
export const showReasons = (view: DiscountView): boolean => view.reasons.length > 1 || (view.reasons.length === 1 && view.reasons[0].cents !== view.discountCents)

/** The one reason, beside "Discounts" when it is the only one: "Discounts · Sibling 10%". */
export const discountsTitle = (view: DiscountView): string =>
  view.reasons.length === 1 && !showReasons(view) ? `${DISCOUNTS_LABEL} · ${view.reasons[0].label}` : DISCOUNTS_LABEL

// ─── The estimate shown before a quote answers ───────────────────────

const offOtherThanStaff = (r: DiscountReason | { discountLabel?: string | null }): boolean => {
  const label = 'label' in r ? r.label : r.discountLabel ?? ''
  return Boolean(label) && label.trim() !== STAFF_PRICE_LABEL
}

/**
 * Whether the totals must wait for the server: a code is being sent, the
 * sibling percent could apply, or the last answer had a reduction other
 * than a staff price. Then the Discounts line, the tax and the total show
 * as placeholders until it answers, never a guess. (A staff price is the
 * server's own number for the viewer, so an estimate may use it.)
 */
export function discountsPending({ code, last, sibling }: { code?: string | null; last?: Pick<ShopQuote, 'discounts' | 'lines'> | null; sibling?: boolean }): boolean {
  if (code) return true
  if (sibling) return true
  if (!last) return false
  return (last.discounts ?? []).some(offOtherThanStaff) || last.lines.some((l) => lineOff(l) && offOtherThanStaff(l))
}

/**
 * The estimate shown while the server hasn't answered for the cart as it is
 * now (see shopCart's estimateQuote, which already uses a staff viewer's
 * staff prices): a line the last answer priced with the same quantity keeps
 * what came off it then, so a line nobody touched doesn't blink back to
 * full price. A line that changed shows its catalogue price until the server
 * says otherwise. Nothing new is taken off here.
 */
export function estimateShown(estimate: ShopQuote, last: ShopQuote | null | undefined, keyOf: (l: QuoteLine) => string): ShopQuote {
  if (!last) return estimate
  const before = new Map(last.lines.map((l) => [keyOf(l), l]))
  let changed = false
  const lines = estimate.lines.map((l) => {
    const b = before.get(keyOf(l))
    const off = b && b.quantity === l.quantity ? lineOff(b) : null
    if (!b || !off || !offOtherThanStaff(b)) return l
    changed = true
    return { ...l, amountCents: b.amountCents, listAmountCents: off.listCents, discountCents: off.offCents, discountLabel: off.label }
  })
  return changed ? { ...estimate, lines } : estimate
}

// ─── The code a family types (the storefront) ────────────────────────

/** A code as sent: what was typed, without spaces, in capitals ("welcome 10" → "WELCOME10"). */
export const normalizeCode = (text: string | null | undefined): string => String(text ?? '').replace(/\s+/g, '').toUpperCase()

/** The most the code box takes (the server's codes are at most 20; a little room for a typo the server will name). */
export const CODE_INPUT_MAX = 30

const STORED_CODE = /^[A-Z0-9-]{1,30}$/

/** One code per school's cart: 'sm.shopCode:<slug>'. */
export const codeStorageKey = (schoolSlug: string): string => `sm.shopCode:${schoolSlug.trim().toLowerCase()}`

/** A stored code, or null when there is none or it can't be read. */
export function parseStoredCode(text: string | null | undefined): string | null {
  const code = normalizeCode(text)
  return STORED_CODE.test(code) ? code : null
}

export interface CodeStore {
  /** The code now (the same value until it changes, for useSyncExternalStore). */
  get(): string | null
  set(code: string | null): void
  /** Reads storage again (another tab changed it). */
  refresh(): void
  subscribe(listener: () => void): () => void
}

const memoryCodes = new Map<string, string | null>()

/**
 * The code kept with one school's cart, until the order is placed or it is
 * removed. In `storage` when it can be, in memory when storage refuses (the
 * cart's own rule), so it survives a reload and checkout.
 */
export function createCodeStore(schoolSlug: string, storage: CartStorage | null): CodeStore {
  const key = codeStorageKey(schoolSlug)
  const listeners = new Set<() => void>()
  const read = (): string | null => {
    if (storage) {
      try {
        const text = storage.getItem(key)
        if (text !== null) return parseStoredCode(text)
      } catch {
        // Fall through to the copy in memory.
      }
    }
    return memoryCodes.get(key) ?? null
  }
  let current = read()
  const emit = () => listeners.forEach((l) => l())
  return {
    get: () => current,
    set(code) {
      current = code === null ? null : parseStoredCode(code)
      memoryCodes.set(key, current)
      if (storage) {
        try {
          if (current === null) storage.removeItem(key)
          else storage.setItem(key, current)
        } catch {
          // Kept in memory.
        }
      }
      emit()
    },
    refresh() {
      const next = read()
      if (next === current) return
      current = next
      emit()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** What the code box shows once the server has read the code: applied with what it took off, or the server's own sentence. */
export type CodeShown =
  | { kind: 'none' }
  | { kind: 'checking'; code: string }
  | { kind: 'applied'; code: string; cents: number }
  | { kind: 'refused'; code: string; message: string }

/**
 * The code box's state: no code; one waiting for the server; applied; or
 * refused with the server's sentence (shown as it is, never re-worded). An
 * answer about another code than the one kept counts as still checking.
 */
export function codeShown(kept: string | null, result: QuoteCode | null | undefined, confirmed: boolean): CodeShown {
  if (!kept) return { kind: 'none' }
  if (!confirmed) return { kind: 'checking', code: kept }
  // The server answered for this cart and code without a word about the code: it wasn't used.
  if (!result) return { kind: 'refused', code: kept, message: CODE_NOT_USED }
  if (normalizeCode(result.code) !== kept) return { kind: 'checking', code: kept }
  if (result.applied) return { kind: 'applied', code: result.code, cents: result.cents }
  return { kind: 'refused', code: result.code, message: result.message?.trim() || CODE_NOT_USED }
}

/** Ours, only when the server gave no sentence of its own. */
export const CODE_NOT_USED = 'That code can’t be used on this order.'

/** The code an order is placed with: only one the server applied to the very cart being sent. */
export const codeToSend = (quote: Pick<ShopQuote, 'code'> | null | undefined, confirmed: boolean): string | undefined =>
  confirmed && quote?.code?.applied ? quote.code.code : undefined

// ─── Codes on the office's screen ────────────────────────────────────

export const CODE_MIN = 3
export const CODE_MAX = 20
export const CODE_PATTERN = /^[A-Z0-9-]{3,20}$/
export const PERCENT_MIN = 1
export const PERCENT_MAX = 100
export const AMOUNT_MIN_CENTS = 50
export const CODE_NOTE_MAX = 500

export const CODE_NAME_PROBLEM = 'Type the code families will enter.'
export const CODE_FORMAT_PROBLEM = 'Use 3 to 20 letters, numbers or hyphens.'
export const PERCENT_PROBLEM = 'Choose a percent from 1 to 100.'
export const AMOUNT_PROBLEM = 'Enter an amount of $0.50 or more.'
export const PRODUCTS_PROBLEM = 'Choose at least one product, or make it for everything.'
export const DATE_PROBLEM = 'Enter a real date.'
export const DATES_ORDER_PROBLEM = 'The last day can’t be before the first.'
export const MIN_ORDER_PROBLEM = 'Enter the smallest order, like 50.00.'
export const USES_PROBLEM = 'Enter a whole number, 1 or more.'
export const CODE_NOTE_PROBLEM = `Keep the note to ${CODE_NOTE_MAX} characters.`
/** The server's 409 USED. */
export const CODE_USED = 'This code has been used, so it can only be turned off.'
/** The server's 409 CODE_EXISTS. */
export const codeExists = (code: string): string => `You already have a code called ${code}.`

/** "Dec 15", never shifted by time zone. */
const day = (iso: string | null | undefined, now?: Date): string => (iso ? shortDate(iso, now) : '')

/**
 * A code's summary, as the server writes it: "10% off everything", "$5.00
 * off 2 products, on orders of $50.00 or more". One chosen product is named
 * when its name is known. The dialog shows it as it is being made.
 */
export function codeSummary(
  c: Pick<DiscountCodeInput, 'kind' | 'percent' | 'amountCents' | 'productIds' | 'minSubtotalCents'>,
  productName?: (productId: string) => string | null | undefined,
): string {
  const off = c.kind === 'percent' ? `${c.percent ?? 0}% off` : `${formatCents(c.amountCents ?? 0)} off`
  const ids = c.productIds ?? []
  const one = ids.length === 1 ? productName?.(ids[0]) : null
  const what = ids.length === 0 ? 'everything' : one ? one : countLabel(ids.length, 'product')
  const min = typeof c.minSubtotalCents === 'number' && c.minSubtotalCents > 0 ? `, on orders of ${formatCents(c.minSubtotalCents)} or more` : ''
  return `${off} ${what}${min}`
}

const STATE_TONES: Record<DiscountState, ChipTone> = { on: 'good', off: 'muted', not_started: 'info', ended: 'neutral', used_up: 'warn' }

/** A code's state as a chip: "On", "Turned off", "Starts Dec 15", "Ended Dec 15", "Used up". */
export function codeStateChip(c: Pick<DiscountCode, 'state' | 'startsOn' | 'endsOn'>, now?: Date): { label: string; tone: ChipTone } {
  const tone = STATE_TONES[c.state] ?? 'neutral'
  switch (c.state) {
    case 'on': return { label: 'On', tone }
    case 'off': return { label: 'Turned off', tone }
    case 'not_started': return { label: c.startsOn ? `Starts ${day(c.startsOn, now)}` : 'Not started', tone }
    case 'ended': return { label: c.endsOn ? `Ended ${day(c.endsOn, now)}` : 'Ended', tone }
    case 'used_up': return { label: 'Used up', tone }
    default: return { label: String(c.state), tone }
  }
}

/** "Not used yet", "Used on 1 order", "Used on 4 orders". */
export const usesLabel = (uses: number): string => (uses > 0 ? `Used on ${countLabel(uses, 'order')}` : 'Not used yet')

/** A code's limits in a line, or null: "Dec 1 to Dec 15 · 96 of 100 left · Once per family". */
export function codeLimitsLine(c: Pick<DiscountCode, 'startsOn' | 'endsOn' | 'maxUses' | 'uses' | 'oncePerFamily'>, now?: Date): string | null {
  const parts: string[] = []
  if (c.startsOn && c.endsOn) parts.push(c.startsOn === c.endsOn ? `On ${day(c.startsOn, now)} only` : `${day(c.startsOn, now)} to ${day(c.endsOn, now)}`)
  else if (c.startsOn) parts.push(`From ${day(c.startsOn, now)}`)
  else if (c.endsOn) parts.push(`Until ${day(c.endsOn, now)}`)
  if (typeof c.maxUses === 'number' && c.maxUses > 0) parts.push(`${Math.max(0, c.maxUses - c.uses)} of ${c.maxUses} left`)
  if (c.oncePerFamily) parts.push('Once per family')
  return parts.length ? parts.join(' · ') : null
}

/** A code that was never used can be deleted; one that was can only be turned off. The server says (`canDelete`); an answer without it falls back to `uses`. */
export const canDeleteCode = (c: Pick<DiscountCode, 'uses' | 'canDelete'>): boolean => (typeof c.canDelete === 'boolean' ? c.canDelete : c.uses === 0)

// ─── The New code / Edit code dialog ─────────────────────────────────

/** The limits a code can have, each behind "Add a limit", and the office's note. */
export type CodeLimit = 'dates' | 'min' | 'uses' | 'family' | 'note'

export const LIMIT_CHOICES: readonly { limit: Exclude<CodeLimit, 'note'>; label: string }[] = [
  { limit: 'dates', label: 'Dates' },
  { limit: 'min', label: 'Smallest order' },
  { limit: 'uses', label: 'Number of uses' },
  { limit: 'family', label: 'Once per family' },
]

export interface CodeDraft {
  code: string
  kind: DiscountKind
  percentText: string
  amountText: string
  /** Everything that can be discounted, or chosen products. */
  scope: 'all' | 'some'
  /** Kept while "Everything" is chosen, so choosing products again brings them back. */
  productIds: string[]
  startsOn: string
  endsOn: string
  minText: string
  maxUsesText: string
  oncePerFamily: boolean
  note: string
  /** The limits shown; a limit that isn't is not sent. */
  limits: CodeLimit[]
}

export type CodeField = 'code' | 'amount' | 'products' | 'dates' | 'min' | 'uses' | 'note'

export const newCodeDraft = (): CodeDraft => ({
  code: '',
  kind: 'percent',
  percentText: '',
  amountText: '',
  scope: 'all',
  productIds: [],
  startsOn: '',
  endsOn: '',
  minText: '',
  maxUsesText: '',
  oncePerFamily: false,
  note: '',
  limits: [],
})

const dollars = (cents: number | null | undefined): string => (typeof cents === 'number' && cents > 0 ? (cents / 100).toFixed(2) : '')

/** A saved code as the dialog edits it: each limit it has is shown. */
export function codeDraftFrom(c: DiscountCode): CodeDraft {
  const limits: CodeLimit[] = []
  if (c.startsOn || c.endsOn) limits.push('dates')
  if (typeof c.minSubtotalCents === 'number' && c.minSubtotalCents > 0) limits.push('min')
  if (typeof c.maxUses === 'number' && c.maxUses > 0) limits.push('uses')
  if (c.oncePerFamily) limits.push('family')
  if (c.note?.trim()) limits.push('note')
  return {
    code: c.code,
    kind: c.kind,
    percentText: typeof c.percent === 'number' ? String(c.percent) : '',
    amountText: dollars(c.amountCents),
    scope: (c.productIds ?? []).length > 0 ? 'some' : 'all',
    productIds: [...(c.productIds ?? [])],
    startsOn: c.startsOn ?? '',
    endsOn: c.endsOn ?? '',
    minText: dollars(c.minSubtotalCents),
    maxUsesText: typeof c.maxUses === 'number' ? String(c.maxUses) : '',
    oncePerFamily: Boolean(c.oncePerFamily),
    note: c.note ?? '',
    limits,
  }
}

/** Shows a limit (Add a limit); "Once per family" is ticked as it is added. */
export const openLimit = (d: CodeDraft, limit: CodeLimit): CodeDraft =>
  d.limits.includes(limit) ? d : { ...d, limits: [...d.limits, limit], ...(limit === 'family' ? { oncePerFamily: true } : {}) }

/** Takes a limit away, with what was typed in it. */
export function closeLimit(d: CodeDraft, limit: CodeLimit): CodeDraft {
  const limits = d.limits.filter((l) => l !== limit)
  if (limit === 'dates') return { ...d, limits, startsOn: '', endsOn: '' }
  if (limit === 'min') return { ...d, limits, minText: '' }
  if (limit === 'uses') return { ...d, limits, maxUsesText: '' }
  if (limit === 'family') return { ...d, limits, oncePerFamily: false }
  return { ...d, limits, note: '' }
}

/** Adds or takes away one chosen product. */
export const toggleCodeProduct = (d: CodeDraft, productId: string): CodeDraft => ({
  ...d,
  productIds: d.productIds.includes(productId) ? d.productIds.filter((id) => id !== productId) : [...d.productIds, productId],
})

const wholeNumber = (text: string): number | null => {
  const t = text.trim()
  return /^\d+$/.test(t) ? Number(t) : null
}

const has = (d: CodeDraft, l: CodeLimit) => d.limits.includes(l)

/**
 * What to fix before the code can be saved, beside each part. Mirrors the
 * server's checks; it decides. `others` are the school's other codes, so a
 * code that exists already says so at once.
 */
export function codeProblems(d: CodeDraft, others: readonly Pick<DiscountCode, 'code' | 'codeId'>[] = [], editingId: string | null = null): Partial<Record<CodeField, string>> {
  const p: Partial<Record<CodeField, string>> = {}
  const code = normalizeCode(d.code)
  if (!code) p.code = CODE_NAME_PROBLEM
  else if (!CODE_PATTERN.test(code)) p.code = CODE_FORMAT_PROBLEM
  else if (others.some((o) => o.codeId !== editingId && normalizeCode(o.code) === code)) p.code = codeExists(code)
  if (d.kind === 'percent') {
    const n = wholeNumber(d.percentText)
    if (n === null || n < PERCENT_MIN || n > PERCENT_MAX) p.amount = PERCENT_PROBLEM
  } else {
    const cents = parseDollars(d.amountText)
    if (cents === null || cents < AMOUNT_MIN_CENTS || cents > PRICE_MAX_CENTS) p.amount = AMOUNT_PROBLEM
  }
  if (d.scope === 'some' && d.productIds.length === 0) p.products = PRODUCTS_PROBLEM
  if (has(d, 'dates')) {
    if ((d.startsOn && !isRealDate(d.startsOn)) || (d.endsOn && !isRealDate(d.endsOn))) p.dates = DATE_PROBLEM
    else if (d.startsOn && d.endsOn && d.endsOn < d.startsOn) p.dates = DATES_ORDER_PROBLEM
  }
  if (has(d, 'min') && d.minText.trim()) {
    const cents = parseDollars(d.minText)
    if (cents === null || cents <= 0 || cents > PRICE_MAX_CENTS * 100) p.min = MIN_ORDER_PROBLEM
  }
  if (has(d, 'uses') && d.maxUsesText.trim()) {
    const n = wholeNumber(d.maxUsesText)
    if (n === null || n < 1 || n > 1000000) p.uses = USES_PROBLEM
  }
  if (has(d, 'note') && d.note.trim().length > CODE_NOTE_MAX) p.note = CODE_NOTE_PROBLEM
  return p
}

/** The whole code the dialog describes (the body of POST /shop/discounts). Check codeProblems first. */
export function codeInput(d: CodeDraft): DiscountCodeInput {
  const min = has(d, 'min') ? parseDollars(d.minText) : null
  const uses = has(d, 'uses') ? wholeNumber(d.maxUsesText) : null
  return {
    code: normalizeCode(d.code),
    kind: d.kind,
    percent: d.kind === 'percent' ? wholeNumber(d.percentText) : null,
    amountCents: d.kind === 'amount' ? parseDollars(d.amountText) : null,
    productIds: d.scope === 'some' ? [...d.productIds] : [],
    startsOn: has(d, 'dates') && d.startsOn ? d.startsOn : null,
    endsOn: has(d, 'dates') && d.endsOn ? d.endsOn : null,
    minSubtotalCents: min && min > 0 ? min : null,
    maxUses: uses && uses > 0 ? uses : null,
    oncePerFamily: has(d, 'family') && d.oncePerFamily,
    note: has(d, 'note') ? d.note.trim() || null : null,
  }
}

const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Only what changed, for PATCH /shop/discounts/:id (a change of kind sends both amounts). */
export function codePatch(d: CodeDraft, c: DiscountCode): Partial<DiscountCodeInput> {
  const next = codeInput(d)
  const was = codeInput(codeDraftFrom(c))
  const patch: Partial<DiscountCodeInput> = {}
  for (const key of Object.keys(next) as (keyof DiscountCodeInput)[]) {
    const a = key === 'productIds' ? [...(next.productIds ?? [])].sort() : next[key]
    const b = key === 'productIds' ? [...(was.productIds ?? [])].sort() : was[key]
    if (!sameValue(a, b)) (patch as Record<string, unknown>)[key] = next[key]
  }
  if ('kind' in patch || 'percent' in patch || 'amountCents' in patch) {
    patch.kind = next.kind
    patch.percent = next.percent
    patch.amountCents = next.amountCents
  }
  return patch
}

/** The summary of what the dialog describes, as it is typed (the amount as far as it can be read). */
export function draftSummary(d: CodeDraft, productName?: (productId: string) => string | null | undefined): string | null {
  const body = codeInput(d)
  if (d.kind === 'percent' && !(typeof body.percent === 'number' && body.percent >= PERCENT_MIN && body.percent <= PERCENT_MAX)) return null
  if (d.kind === 'amount' && !(typeof body.amountCents === 'number' && body.amountCents >= AMOUNT_MIN_CENTS)) return null
  if (d.scope === 'some' && d.productIds.length === 0) return null
  return codeSummary(body, productName)
}

/** Where a refused save's sentence belongs in the dialog, or null to show it above the buttons. */
export function codeErrorPlace(message: string, code?: string | null): CodeField | null {
  if (code === 'CODE_EXISTS') return 'code'
  const m = message.toLowerCase()
  if (/percent|amount|\$0\.50|off\b/.test(m)) return 'amount'
  if (/product/.test(m)) return 'products'
  if (/\bdays?\b|\bdate|starts?\b|ends?\b/.test(m)) return 'dates'
  if (/orders? of|smallest|subtotal/.test(m)) return 'min'
  if (/\buses\b|\btimes\b/.test(m)) return 'uses'
  if (/\bnote\b/.test(m)) return 'note'
  if (/\bcode\b|letters|hyphens/.test(m)) return 'code'
  return null
}

/** "WELCOME10 is on." and friends: the toast after a code is turned on or off. */
export const toggledMessage = (code: string, active: boolean): string => (active ? `${code} is on. Families can use it.` : `${code} is turned off. Families can’t use it until you turn it on.`)

// The School Shop's catalogue (slice 1): how products, sizes, stock and the
// shop's settings are worded, the checks that mirror the server's limits, and
// the draft editing behind the product editor and Shop settings. Pure, so the
// web and the app share it (shop.test.ts). The server checks everything again
// and is the authority; these only say what's wrong before anything is sent.

import { centsToInput, formatCents, parseDollars } from './paymentField'
import { rateChoices, type RateChoice } from './paymentTax'
import type {
  ProductWhoCanOrder,
  ShopCategory,
  ShopNotifyMode,
  ShopProduct,
  ShopProductCounts,
  ShopProductPatch,
  ShopProductStatus,
  ShopProductTax,
  ShopSettings,
  ShopSettingsInput,
  ShopTaxRate,
  ShopVariant,
  ShopVariantInput,
  ShopVariantsInput,
  ShopWhoCanOrder,
  StockAdjustInput,
  StockAdjustMode,
  StockAdjustReason,
  StockMovement,
  StockRow,
  TaxMode,
} from '@/services/types/shop'

// ─── The server's limits ─────────────────────────────────────────────

export const PRICE_MIN_CENTS = 50
export const PRICE_MAX_CENTS = 1000000
export const PRODUCT_NAME_MAX = 120
export const DESCRIPTION_MAX = 2000
export const AVAILABILITY_NOTE_MAX = 200
export const MAX_PER_ORDER_MIN = 1
export const MAX_PER_ORDER_MAX = 99
export const CATEGORY_NAME_MAX = 40
export const SIZE_LABEL_MAX = 40
export const MAX_SIZES = 40
export const MAX_PHOTOS = 6
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024
export const PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp']
/** What the file picker offers. */
export const PHOTO_ACCEPT = PHOTO_TYPES.join(',')
export const ALT_MAX = 160
export const SHOP_NAME_MAX = 80
export const SHOP_TEXT_MAX = 1000
export const HOLD_DAYS_MIN = 1
export const HOLD_DAYS_MAX = 60
export const MAX_EXTRA_EMAILS = 10
export const STOCK_NOTE_MAX = 200
export const STOCK_QTY_MAX = 100000
/** 1 to 3 left is low, until the school sets its own mark (and always for what families see). */
export const LOW_STOCK_MAX = 3
/** The school's own low mark (Shop settings, slice 5). */
export const LOW_STOCK_AT_MIN = 1
export const LOW_STOCK_AT_MAX = 50
/** The label of the one variant a product without sizes has. */
export const ONE_SIZE_LABEL = 'One size'

// ─── The server's words ──────────────────────────────────────────────

export const PRICE_PROBLEM = 'Enter a price between $0.50 and $10,000.00.'
export const PHOTO_LIMIT = 'A product can have up to 6 photos.'
export const PHOTO_TOO_BIG = 'That photo is over 8 MB.'
export const PHOTO_TYPE = 'Use a JPEG, PNG or WebP photo.'
/** Ours: the upload never got an answer. */
export const PHOTO_UPLOAD_FAILED = 'The photo didn’t upload. Check your connection and try again.'
export const GET_ORDER_PROBLEM = 'Choose at least one way for families to get their order.'
export const HAS_ORDERS = 'This product has been ordered, so it can only be archived.'

/** saleProblems, in the server's order. */
export const SALE_PROBLEMS = {
  price: 'Give it a price.',
  sizeNames: 'Every size needs a name.',
  visibleSize: "It needs at least one size that isn't hidden.",
  payment: 'Your shop needs a way to be paid: connect Stripe, or allow paying at the office in Shop settings.',
} as const

// ─── Small words ─────────────────────────────────────────────────────

/** "1 photo", "3 photos", "no photo". */
export const countLabel = (n: number, one: string, many = `${one}s`, none = `no ${one}`): string =>
  n === 0 ? none : `${n} ${n === 1 ? one : many}`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A real calendar date written 'YYYY-MM-DD'. */
export function isRealDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
}

/** 'YYYY-MM-DD' as "Dec 5", with the year when it isn't this year: "Jan 12, 2028". Never shifted by time zone. */
export function shortDate(iso: string, now: Date = new Date()): string {
  if (!isRealDate(iso)) return iso
  const [y, mo, d] = iso.split('-').map(Number)
  const day = `${MONTHS[mo - 1]} ${d}`
  return y === now.getFullYear() ? day : `${day}, ${y}`
}

// ─── Status ──────────────────────────────────────────────────────────

export const STATUS_LABELS: Record<ShopProductStatus, string> = {
  draft: 'Draft',
  active: 'On sale',
  archived: 'Archived',
}

export const statusLabel = (status: ShopProductStatus): string => STATUS_LABELS[status] ?? status

/** The Products page's tabs, in order. */
export const PRODUCT_TABS: readonly { status: ShopProductStatus; label: string }[] = [
  { status: 'active', label: 'On sale' },
  { status: 'draft', label: 'Drafts' },
  { status: 'archived', label: 'Archived' },
]

/** "On sale · 7". */
export const tabLabel = (status: ShopProductStatus, counts: ShopProductCounts | null | undefined): string => {
  const label = PRODUCT_TABS.find((t) => t.status === status)?.label ?? statusLabel(status)
  return counts ? `${label} · ${counts[status] ?? 0}` : label
}

export const isProductStatus = (value: string | null | undefined): value is ShopProductStatus =>
  value === 'draft' || value === 'active' || value === 'archived'

export type ChipTone = 'good' | 'neutral' | 'warn' | 'bad' | 'info' | 'muted'

/**
 * A product's chip: Draft, On sale, Archived, or for a product on sale with a
 * deadline "Order by Dec 5", and "Ordering closed" once it has passed.
 */
export function productChip(
  p: Pick<ShopProduct, 'status' | 'orderBy' | 'orderingClosed'>,
  now: Date = new Date(),
): { label: string; tone: ChipTone } {
  if (p.status === 'archived') return { label: 'Archived', tone: 'muted' }
  if (p.status === 'draft') return { label: 'Draft', tone: 'neutral' }
  if (p.orderingClosed) return { label: 'Ordering closed', tone: 'warn' }
  if (p.orderBy) return { label: `Order by ${shortDate(p.orderBy, now)}`, tone: 'warn' }
  return { label: 'On sale', tone: 'good' }
}

export interface StatusMove {
  to: ShopProductStatus
  label: string
  /** Asked about first. */
  confirm: boolean
}

/** Where a product can go from here (the server's rules). */
export function statusMoves(status: ShopProductStatus): StatusMove[] {
  if (status === 'draft') return [{ to: 'active', label: 'Put on sale', confirm: false }, { to: 'archived', label: 'Archive', confirm: true }]
  if (status === 'active') return [{ to: 'draft', label: 'Take off sale', confirm: true }, { to: 'archived', label: 'Archive', confirm: true }]
  return [{ to: 'draft', label: 'Restore to drafts', confirm: false }]
}

/** The toast after a status change. */
export function statusChangedMessage(name: string, from: ShopProductStatus, to: ShopProductStatus): string {
  if (to === 'active') return `${name} is on sale`
  if (to === 'archived') return `${name} is archived`
  return from === 'archived' ? `${name} is back in drafts` : `${name} is off sale, saved as a draft`
}

// ─── Prices ──────────────────────────────────────────────────────────

export const isValidPrice = (cents: number | null | undefined): cents is number =>
  typeof cents === 'number' && Number.isInteger(cents) && cents >= PRICE_MIN_CENTS && cents <= PRICE_MAX_CENTS

/** "$18.00", or "No price". */
export const priceLabel = (cents: number | null | undefined): string => (cents == null ? 'No price' : formatCents(cents))

/** "$24.00", "$24.00 to $27.00", or "No price". */
export function priceRangeLabel(range: { minCents: number; maxCents: number } | null | undefined): string {
  if (!range) return 'No price'
  return range.minCents === range.maxCents ? formatCents(range.minCents) : `${formatCents(range.minCents)} to ${formatCents(range.maxCents)}`
}

/** What the Products table shows in Price. */
export const productPriceLabel = (p: Pick<ShopProduct, 'priceRange' | 'priceCents'>): string =>
  p.priceRange ? priceRangeLabel(p.priceRange) : priceLabel(p.priceCents)

/** "7 sizes · 3 photos", "One size · 1 photo", "6 sizes, 1 hidden · no photo". */
export function productFacts(p: Pick<ShopProduct, 'hasSizes' | 'variants' | 'images'>): string {
  const hidden = p.variants.filter((v) => v.hidden).length
  const sizes = p.hasSizes
    ? `${countLabel(p.variants.length, 'size', 'sizes', 'No sizes')}${hidden ? `, ${hidden} hidden` : ''}`
    : ONE_SIZE_LABEL
  return `${sizes} · ${countLabel(p.images.length, 'photo')}`
}

// ─── Stock ───────────────────────────────────────────────────────────

export type StockTone = 'none' | 'out' | 'low' | 'ok'

/** The school's low mark as sent (`lowStockAt`), or 3 when it isn't one. */
export const lowMark = (lowStockAt: number | null | undefined): number =>
  typeof lowStockAt === 'number' && Number.isInteger(lowStockAt) && lowStockAt >= LOW_STOCK_AT_MIN && lowStockAt <= LOW_STOCK_AT_MAX
    ? lowStockAt
    : LOW_STOCK_MAX

/** Sold out, low (from 1 to the school's mark), fine, or not counted. */
export const stockToneAt = (qty: number | null | undefined, lowAt: number): StockTone =>
  qty == null ? 'none' : qty <= 0 ? 'out' : qty <= lowAt ? 'low' : 'ok'

/** The same, at the fixed mark of 3 (one argument, so `.map(stockTone)` stays safe). */
export const stockTone = (qty: number | null | undefined): StockTone => stockToneAt(qty, LOW_STOCK_MAX)

/** "Not counted", "Sold out", "3 left". */
export const stockLabel = (qty: number | null | undefined): string =>
  qty == null ? 'Not counted' : qty <= 0 ? 'Sold out' : `${qty} left`

export interface StockSummary {
  /** Sold-out sizes first, then low ones. */
  chips: { label: string; tone: 'out' | 'low' }[]
  /** Called-out sizes beyond the chips shown. */
  more: number
  /** Shown when nothing is called out. */
  text: string | null
}

/**
 * The Products table's Stock cell: sold-out and low sizes called out
 * ("Youth L sold out", "Youth M · 3"), otherwise how many are in stock, or
 * "Not counted". Hidden sizes don't count.
 */
export function productStockSummary(p: Pick<ShopProduct, 'hasSizes' | 'variants'>, maxChips = 3, lowAt: number = LOW_STOCK_MAX): StockSummary {
  const visible = p.variants.filter((v) => !v.hidden)
  if (visible.length === 0) return { chips: [], more: 0, text: '—' }
  const counted = visible.filter((v) => v.stockQty !== null)
  if (counted.length === 0) return { chips: [], more: 0, text: 'Not counted' }
  if (!p.hasSizes) {
    const qty = counted[0].stockQty as number
    const tone = stockToneAt(qty, lowAt)
    if (tone === 'out' || tone === 'low') return { chips: [{ label: stockLabel(qty), tone }], more: 0, text: null }
    return { chips: [], more: 0, text: `${qty} in stock` }
  }
  const out = counted.filter((v) => stockToneAt(v.stockQty, lowAt) === 'out').map((v) => ({ label: `${v.label} sold out`, tone: 'out' as const }))
  const low = counted.filter((v) => stockToneAt(v.stockQty, lowAt) === 'low').map((v) => ({ label: `${v.label} · ${v.stockQty}`, tone: 'low' as const }))
  const all = [...out, ...low]
  if (all.length > 0) return { chips: all.slice(0, maxChips), more: Math.max(0, all.length - maxChips), text: null }
  const total = counted.reduce((sum, v) => sum + (v.stockQty as number), 0)
  const notCounted = visible.length - counted.length
  return { chips: [], more: 0, text: notCounted ? `${total} in stock · ${notCounted} not counted` : `${total} in stock` }
}

/** "Polo shirt, navy · Youth M", or just the product for one size. */
export const stockRowName = (row: Pick<StockRow, 'hasSizes' | 'productName' | 'label'>): string =>
  row.hasSizes ? `${row.productName} · ${row.label}` : row.productName

/** Whether a stock row needs looking at: a visible size that is low or sold out. */
export const stockNeedsAttention = (row: Pick<StockRow, 'stockQty' | 'hidden'>, lowAt: number = LOW_STOCK_MAX): boolean => {
  const tone = stockToneAt(row.stockQty, lowAt)
  return !row.hidden && (tone === 'out' || tone === 'low')
}

/** Low and sold-out sizes, as the shop's summary counts them: visible sizes of products on sale. */
export function stockCounts(rows: readonly StockRow[], lowAt: number = LOW_STOCK_MAX): { low: number; soldOut: number } {
  let low = 0
  let soldOut = 0
  for (const r of rows) {
    if (r.hidden || r.productStatus !== 'active') continue
    const tone = stockToneAt(r.stockQty, lowAt)
    if (tone === 'low') low++
    else if (tone === 'out') soldOut++
  }
  return { low, soldOut }
}

/** The Stock page's search and its "Low and sold out" filter. */
export function filterStockRows(
  rows: readonly StockRow[],
  { q = '', attention = false, lowAt = LOW_STOCK_MAX }: { q?: string; attention?: boolean; lowAt?: number } = {},
): StockRow[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((r) => {
    if (attention && !stockNeedsAttention(r, lowAt)) return false
    const text = `${r.productName} ${r.label}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

// ─── Stock adjustments ───────────────────────────────────────────────

export const ADJUST_MODES: readonly { mode: StockAdjustMode; label: string; hint: string }[] = [
  { mode: 'add', label: 'Add or remove', hint: 'A delivery came in, or some went missing. Use a minus sign to take some away.' },
  { mode: 'set', label: 'Set after a count', hint: 'You counted the shelf. This becomes the number in stock.' },
  { mode: 'untrack', label: 'Stop counting', hint: 'It’s always available, like something made to order.' },
]

export const ADJUST_REASONS: readonly { reason: StockAdjustReason; label: string }[] = [
  { reason: 'delivery', label: 'A delivery' },
  { reason: 'count', label: 'A count' },
  { reason: 'correction', label: 'A correction' },
]

export const defaultAdjustReason = (mode: StockAdjustMode): StockAdjustReason =>
  mode === 'add' ? 'delivery' : mode === 'set' ? 'count' : 'correction'

export interface AdjustDraft {
  mode: StockAdjustMode
  quantityText: string
  reason: StockAdjustReason
  note: string
}

export const newAdjustDraft = (mode: StockAdjustMode = 'add'): AdjustDraft => ({ mode, quantityText: '', reason: defaultAdjustReason(mode), note: '' })

/** A typed whole number, allowing "+5", "-2" and the "−" minus sign; null otherwise. */
export function parseWholeNumber(text: string): number | null {
  const clean = String(text ?? '').trim().replace(/^−/, '-').replace(/^\+/, '')
  if (!/^-?\d+$/.test(clean)) return null
  const n = Number(clean)
  return Number.isSafeInteger(n) ? n : null
}

/** What the size will have after this adjustment (null: not counted), or undefined while the draft isn't valid. */
export function adjustResult(draft: AdjustDraft, currentQty: number | null): number | null | undefined {
  if (draft.mode === 'untrack') return null
  const q = parseWholeNumber(draft.quantityText)
  if (q === null) return undefined
  if (draft.mode === 'set') return q >= 0 && q <= STOCK_QTY_MAX ? q : undefined
  if (q === 0) return undefined
  const next = (currentQty ?? 0) + q
  return next >= 0 ? next : undefined
}

/** What to fix before an adjustment can be sent, or null. Mirrors the server; it decides. */
export function adjustProblem(draft: AdjustDraft, currentQty: number | null): string | null {
  if (draft.note.trim().length > STOCK_NOTE_MAX) return `Keep the note to ${STOCK_NOTE_MAX} characters.`
  if (draft.mode === 'untrack') return currentQty === null ? 'This size isn’t counted already.' : null
  const q = parseWholeNumber(draft.quantityText)
  if (draft.mode === 'set') {
    return q === null || q < 0 || q > STOCK_QTY_MAX ? 'Enter how many you counted, from 0 to 100,000.' : null
  }
  if (q === null || q === 0) return 'Enter how many to add, or a minus number to take some away.'
  if (Math.abs(q) > STOCK_QTY_MAX) return 'Enter a number up to 100,000.'
  const current = currentQty ?? 0
  if (current + q < 0) return `That would take it below zero. It has ${current}.`
  return null
}

/** The body of POST /shop/stock/adjust. Check adjustProblem first. */
export function adjustInput(variantId: string, draft: AdjustDraft): StockAdjustInput {
  const note = draft.note.trim()
  const body: StockAdjustInput = { variantId, mode: draft.mode, reason: draft.reason }
  if (draft.mode !== 'untrack') body.quantity = parseWholeNumber(draft.quantityText) ?? 0
  if (note) body.note = note
  return body
}

const MOVEMENT_REASONS: Record<string, string> = {
  set: 'Changed in the product',
  delivery: 'Delivery',
  count: 'Counted',
  correction: 'Correction',
  order: 'Ordered',
  cancel: 'Order cancelled',
  expire: 'Unpaid order ended',
  refund: 'Refunded',
  swap: 'Size swapped',
}

export const movementReasonLabel = (reason: string): string => MOVEMENT_REASONS[reason] ?? reason

/** "+20, now 23", "−2, now 3", "Counting from 15", "Stopped counting". */
export function movementChange(m: Pick<StockMovement, 'delta' | 'resultingQty'>): string {
  if (m.resultingQty === null) return 'Stopped counting'
  if (m.delta === 0) return `Counting from ${m.resultingQty}`
  const sign = m.delta > 0 ? '+' : '−'
  return `${sign}${Math.abs(m.delta)}, now ${m.resultingQty}`
}

// ─── Sizes: presets and the editor's draft ───────────────────────────

export interface SizePreset {
  id: string
  label: string
  sizes: readonly string[]
}

export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: 'youth', label: 'Youth XS–XL', sizes: ['Youth XS', 'Youth S', 'Youth M', 'Youth L', 'Youth XL'] },
  { id: 'adult', label: 'Adult S–XXL', sizes: ['Adult S', 'Adult M', 'Adult L', 'Adult XL', 'Adult XXL'] },
  { id: 'kids', label: 'Sizes 4–16', sizes: ['Size 4', 'Size 6', 'Size 8', 'Size 10', 'Size 12', 'Size 14', 'Size 16'] },
]

/** One size as the editor holds it: text as typed. */
export interface SizeRowDraft {
  /** The variantId, or a made-up key for a new size. */
  key: string
  variantId: string | null
  label: string
  /** Its own price; empty uses the product's. */
  priceText: string
  /** Empty: not counted. */
  stockText: string
  hidden: boolean
  soldCount: number
}

export interface SizesDraft {
  hasSizes: boolean
  rows: SizeRowDraft[]
  /** The sizes put aside by switching to one size; switching back before saving brings them back. */
  setAside: SizeRowDraft[] | null
}

let newKeySeq = 0
const newRowKey = () => `new-${++newKeySeq}`

/** Two names are the same size whatever their case and spacing. */
export const sameSizeName = (a: string, b: string): boolean =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()

const rowFromVariant = (v: ShopVariant): SizeRowDraft => ({
  key: v.variantId,
  variantId: v.variantId,
  label: v.label,
  priceText: v.priceCents == null ? '' : centsToInput(v.priceCents),
  stockText: v.stockQty == null ? '' : String(v.stockQty),
  hidden: v.hidden,
  soldCount: v.soldCount,
})

export function sizesDraftFrom(p: Pick<ShopProduct, 'hasSizes' | 'variants'>): SizesDraft {
  return { hasSizes: p.hasSizes, rows: [...p.variants].sort((a, b) => a.sortOrder - b.sortOrder).map(rowFromVariant), setAside: null }
}

const blankRow = (): SizeRowDraft => ({ key: newRowKey(), variantId: null, label: '', priceText: '', stockText: '', hidden: false, soldCount: 0 })

/** "It comes in sizes". The single "One size" row waits for a name; sizes put aside come back. */
export function switchToSizes(draft: SizesDraft): SizesDraft {
  if (draft.hasSizes) return draft
  if (draft.setAside && draft.setAside.length > 0) {
    const one = draft.rows[0]
    const rows = draft.setAside.map((r) => (one && r.key === one.key ? { ...r, stockText: one.stockText } : r))
    return { hasSizes: true, rows, setAside: null }
  }
  const rows = draft.rows.length > 0 ? draft.rows.map((r) => (sameSizeName(r.label, ONE_SIZE_LABEL) ? { ...r, label: '' } : r)) : [blankRow()]
  return { hasSizes: true, rows, setAside: null }
}

/** "One size": the first size stays (renamed "One size", the product's price); the rest go when saved. */
export function switchToOneSize(draft: SizesDraft): SizesDraft {
  if (!draft.hasSizes) return draft
  const first = draft.rows[0] ?? blankRow()
  return {
    hasSizes: false,
    rows: [{ ...first, label: ONE_SIZE_LABEL, priceText: '', hidden: false }],
    setAside: draft.rows.length > 0 ? draft.rows : null,
  }
}

/** Whether every size of a preset is already in the list. */
export const presetAdded = (draft: SizesDraft, preset: SizePreset): boolean =>
  draft.hasSizes && preset.sizes.every((s) => draft.rows.some((r) => sameSizeName(r.label, s)))

/**
 * Adds a preset's sizes that aren't there yet (whatever their case),
 * filling sizes still waiting for a name first, and never past 40 sizes.
 */
export function addPresetSizes(draft: SizesDraft, preset: SizePreset): SizesDraft {
  const base = switchToSizes(draft)
  const missing = preset.sizes.filter((s) => !base.rows.some((r) => sameSizeName(r.label, s)))
  const rows = [...base.rows]
  for (const label of missing) {
    const blank = rows.findIndex((r) => r.label.trim() === '')
    if (blank >= 0) rows[blank] = { ...rows[blank], label }
    else if (rows.length < MAX_SIZES) rows.push({ ...blankRow(), label })
  }
  return { ...base, rows }
}

/** "Add a size": a new empty size at the end (not past 40). */
export function addSize(draft: SizesDraft): SizesDraft {
  const base = switchToSizes(draft)
  // Switching from one size already left a size waiting for its name.
  if (base !== draft && base.rows.some((r) => r.label.trim() === '')) return base
  if (base.rows.length >= MAX_SIZES) return base
  return { ...base, rows: [...base.rows, blankRow()] }
}

export type SizeRowPatch = Partial<Pick<SizeRowDraft, 'label' | 'priceText' | 'stockText' | 'hidden'>>

export const updateSize = (draft: SizesDraft, key: string, patch: SizeRowPatch): SizesDraft => ({
  ...draft,
  rows: draft.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)),
})

/** A copy of the list with one item moved up (-1) or down (+1); the same order when it can't move. */
export function moveItem<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta
  const copy = [...list]
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return copy
  ;[copy[index], copy[to]] = [copy[to], copy[index]]
  return copy
}

export function moveSize(draft: SizesDraft, key: string, delta: -1 | 1): SizesDraft {
  return { ...draft, rows: moveItem(draft.rows, draft.rows.findIndex((r) => r.key === key), delta) }
}

/** Why a size can't be removed, or null. An ordered size can only be hidden. */
export function sizeRemoveBlock(draft: SizesDraft, row: SizeRowDraft): string | null {
  if (row.soldCount > 0) return 'It has been ordered, so hide it instead.'
  if (draft.rows.length <= 1) return 'A product needs at least one size.'
  return null
}

export function removeSize(draft: SizesDraft, key: string): SizesDraft {
  const row = draft.rows.find((r) => r.key === key)
  if (!row || sizeRemoveBlock(draft, row)) return draft
  return { ...draft, rows: draft.rows.filter((r) => r.key !== key) }
}

export interface SizesProblems {
  /** Beside each size, by key. */
  rows: Record<string, { label?: string; price?: string; stock?: string }>
  /** About the list as a whole. */
  general: string | null
  /** The first problem anywhere, for a summary. */
  first: string | null
}

const STOCK_TEXT_PROBLEM = 'Enter a whole number from 0 to 100,000, or leave it empty.'

const stockFromText = (text: string): number | null | undefined => {
  const t = text.trim()
  if (!t) return null
  if (!/^\d+$/.test(t)) return undefined
  const n = Number(t)
  return n <= STOCK_QTY_MAX ? n : undefined
}

const priceFromText = (text: string): number | null | undefined => {
  const t = text.trim()
  if (!t) return null
  const cents = parseDollars(t)
  return isValidPrice(cents) ? cents : undefined
}

/** What to fix before the sizes can be saved. Mirrors the server; it decides. */
export function sizesProblems(draft: SizesDraft): SizesProblems {
  const rows: SizesProblems['rows'] = {}
  let general: string | null = null
  const put = (key: string, field: 'label' | 'price' | 'stock', message: string) => {
    rows[key] = { ...rows[key], [field]: rows[key]?.[field] ?? message }
  }
  if (draft.hasSizes) {
    if (draft.rows.length === 0) general = 'Add at least one size.'
    else if (draft.rows.length > MAX_SIZES) general = `A product can have up to ${MAX_SIZES} sizes.`
    draft.rows.forEach((r, i) => {
      const label = r.label.trim()
      if (!label) put(r.key, 'label', 'Give this size a name.')
      else if (label.length > SIZE_LABEL_MAX) put(r.key, 'label', `Keep size names to ${SIZE_LABEL_MAX} characters.`)
      else if (draft.rows.slice(0, i).some((o) => sameSizeName(o.label, label))) put(r.key, 'label', `You have two sizes called ${label}.`)
      if (priceFromText(r.priceText) === undefined) put(r.key, 'price', PRICE_PROBLEM)
    })
  }
  for (const r of draft.rows) if (stockFromText(r.stockText) === undefined) put(r.key, 'stock', STOCK_TEXT_PROBLEM)
  const firstRow = draft.rows.map((r) => rows[r.key]).find(Boolean)
  const first = general ?? (firstRow ? firstRow.label ?? firstRow.price ?? firstRow.stock ?? null : null)
  return { rows, general, first }
}

/** The body of PUT …/variants. Check sizesProblems first. */
export function sizesPayload(draft: SizesDraft): ShopVariantsInput {
  const withId = (r: SizeRowDraft): Pick<ShopVariantInput, 'variantId'> => (r.variantId ? { variantId: r.variantId } : {})
  if (!draft.hasSizes) {
    const r = draft.rows[0]
    return {
      hasSizes: false,
      variants: r ? [{ ...withId(r), label: ONE_SIZE_LABEL, priceCents: null, stockQty: stockFromText(r.stockText) ?? null, hidden: false }] : [],
    }
  }
  return {
    hasSizes: true,
    variants: draft.rows.map((r) => ({
      ...withId(r),
      label: r.label.trim(),
      priceCents: priceFromText(r.priceText) ?? null,
      stockQty: stockFromText(r.stockText) ?? null,
      hidden: r.hidden,
    })),
  }
}

// What a typed price or number means, for telling an edit from the saved
// value: "24" and "24.00" are the same price, while "24x" is an edit.
const priceKey = (text: string): string => {
  const t = text.trim()
  if (!t) return ''
  const cents = parseDollars(t)
  return cents === null ? `?${t}` : String(cents)
}
const intKey = (text: string): string => {
  const t = text.trim()
  if (!t) return ''
  return /^\d+$/.test(t) ? String(Number(t)) : `?${t}`
}

const sizesKey = (d: SizesDraft): string =>
  JSON.stringify([
    d.hasSizes,
    d.rows.map((r) => [r.variantId, d.hasSizes ? r.label.trim() : ONE_SIZE_LABEL, d.hasSizes ? priceKey(r.priceText) : '', intKey(r.stockText), d.hasSizes && r.hidden]),
  ])

/** Whether the sizes differ from what's saved. */
export const sizesDirty = (draft: SizesDraft, p: Pick<ShopProduct, 'hasSizes' | 'variants'>): boolean =>
  sizesKey(draft) !== sizesKey(sizesDraftFrom(p))

// ─── Product details: the editor's draft ─────────────────────────────

export interface DetailsDraft {
  name: string
  priceText: string
  description: string
  /** '' for none. */
  categoryId: string
  /** '' for no tax. */
  taxRateId: string
  whoCanOrder: ProductWhoCanOrder
  maxPerOrderText: string
  /** 'YYYY-MM-DD', or '' for no deadline. */
  orderBy: string
  availabilityNote: string
}

export type DetailsField = keyof DetailsDraft

export const detailsDraftFrom = (p: ShopProduct): DetailsDraft => ({
  name: p.name,
  priceText: p.priceCents == null ? '' : centsToInput(p.priceCents),
  description: p.description ?? '',
  categoryId: p.categoryId ?? '',
  taxRateId: p.taxRateId ?? '',
  whoCanOrder: p.whoCanOrder,
  maxPerOrderText: String(p.maxPerOrder),
  orderBy: p.orderBy ?? '',
  availabilityNote: p.availabilityNote ?? '',
})

/** What's wrong with a product's name, or null (also for "New product"). */
export function productNameProblem(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Give it a name.'
  if (n.length > PRODUCT_NAME_MAX) return `Keep the name to ${PRODUCT_NAME_MAX} characters.`
  return null
}

/** What to fix before the details can be saved, beside each field. Mirrors the server; it decides. */
export function detailsProblems(d: DetailsDraft): Partial<Record<DetailsField, string>> {
  const problems: Partial<Record<DetailsField, string>> = {}
  const name = productNameProblem(d.name)
  if (name) problems.name = name
  if (priceFromText(d.priceText) === undefined) problems.priceText = PRICE_PROBLEM
  if (d.description.trim().length > DESCRIPTION_MAX) problems.description = 'Keep the description to 2,000 characters.'
  if (d.availabilityNote.trim().length > AVAILABILITY_NOTE_MAX) problems.availabilityNote = `Keep the note to ${AVAILABILITY_NOTE_MAX} characters.`
  const most = intKey(d.maxPerOrderText)
  if (!most || most.startsWith('?') || Number(most) < MAX_PER_ORDER_MIN || Number(most) > MAX_PER_ORDER_MAX) {
    problems.maxPerOrderText = 'Enter a number from 1 to 99.'
  }
  if (d.orderBy && !isRealDate(d.orderBy)) problems.orderBy = 'Enter a real date, or leave it empty.'
  return problems
}

const orNull = (text: string): string | null => text.trim() || null

/** Only the fields that changed, for PATCH /shop/products/:id. Check detailsProblems first. */
export function detailsPatch(d: DetailsDraft, p: ShopProduct): ShopProductPatch {
  const patch: ShopProductPatch = {}
  const name = d.name.trim()
  if (name !== p.name) patch.name = name
  const price = priceFromText(d.priceText)
  if (price !== undefined && price !== p.priceCents) patch.priceCents = price
  if (orNull(d.description) !== (p.description ?? null)) patch.description = orNull(d.description)
  if ((d.categoryId || null) !== p.categoryId) patch.categoryId = d.categoryId || null
  if ((d.taxRateId || null) !== p.taxRateId) patch.taxRateId = d.taxRateId || null
  if (d.whoCanOrder !== p.whoCanOrder) patch.whoCanOrder = d.whoCanOrder
  const most = Number(intKey(d.maxPerOrderText))
  if (Number.isInteger(most) && most !== p.maxPerOrder) patch.maxPerOrder = most
  if ((d.orderBy || null) !== p.orderBy) patch.orderBy = d.orderBy || null
  if (orNull(d.availabilityNote) !== (p.availabilityNote ?? null)) patch.availabilityNote = orNull(d.availabilityNote)
  return patch
}

const detailsKey = (d: DetailsDraft): string =>
  JSON.stringify([
    d.name.trim(),
    priceKey(d.priceText),
    d.description.trim(),
    d.categoryId,
    d.taxRateId,
    d.whoCanOrder,
    intKey(d.maxPerOrderText),
    d.orderBy,
    d.availabilityNote.trim(),
  ])

/** Whether the details differ from what's saved (an unreadable price counts as a change). */
export const detailsDirty = (d: DetailsDraft, p: ShopProduct): boolean => detailsKey(d) !== detailsKey(detailsDraftFrom(p))

export type ErrorPlace = DetailsField | 'sizes' | null

const FIELD_NAMES: Record<string, DetailsField | 'sizes'> = {
  name: 'name',
  priceCents: 'priceText',
  price: 'priceText',
  description: 'description',
  categoryId: 'categoryId',
  taxRateId: 'taxRateId',
  whoCanOrder: 'whoCanOrder',
  maxPerOrder: 'maxPerOrderText',
  orderBy: 'orderBy',
  availabilityNote: 'availabilityNote',
  variants: 'sizes',
}

/**
 * Where a refused save's message belongs in the editor: the field the server
 * names in `data.field` when it does, otherwise the field the message is
 * about, or null to show it at the top.
 */
export function errorPlace(message: string, data?: unknown): ErrorPlace {
  const field = data && typeof data === 'object' ? (data as { field?: unknown }).field : undefined
  if (typeof field === 'string' && FIELD_NAMES[field]) return FIELD_NAMES[field]
  const m = message.toLowerCase()
  if (/\bsizes?\b/.test(m)) return 'sizes'
  if (/\bpaid\b|stripe/.test(m)) return null
  if (/\bprice\b/.test(m)) return 'priceText'
  if (/\bdescription\b/.test(m)) return 'description'
  if (/\bper order\b|1 to 99/.test(m)) return 'maxPerOrderText'
  if (/\bdate\b|order by/.test(m)) return 'orderBy'
  if (/\bnote\b/.test(m)) return 'availabilityNote'
  if (/\bcategory\b/.test(m)) return 'categoryId'
  if (/\btax\b|\brate\b/.test(m)) return 'taxRateId'
  if (/\bname\b/.test(m)) return 'name'
  return null
}

// ─── Before it can go on sale ────────────────────────────────────────

export interface ChecklistItem {
  key: string
  label: string
  /** A sentence after the label. */
  detail?: string
  done: boolean
}

const sameSentence = (a: string, b: string): boolean => {
  const clean = (s: string) => s.trim().replace(/[’‘]/g, "'").replace(/\.$/, '').toLowerCase()
  return clean(a) === clean(b)
}

/**
 * "Before it can go on sale", from the product's saleProblems: what it has,
 * ticked, and what it still needs. A problem this list doesn't know (a newer
 * server) shows as its own unticked line.
 */
export function saleChecklist(problems: readonly string[]): ChecklistItem[] {
  const has = (p: string) => problems.some((x) => sameSentence(x, p))
  const known: ChecklistItem[] = [
    { key: 'name', label: 'A name', done: true },
    { key: 'price', label: 'A price of at least $0.50', done: !has(SALE_PROBLEMS.price) },
    { key: 'sizeNames', label: 'Every size has a name', done: !has(SALE_PROBLEMS.sizeNames) },
    { key: 'visibleSize', label: 'At least one size that isn’t hidden', done: !has(SALE_PROBLEMS.visibleSize) },
    {
      key: 'payment',
      label: 'A way to be paid.',
      detail: 'Connect Stripe, or allow paying at the office in Shop settings.',
      done: !has(SALE_PROBLEMS.payment),
    },
  ]
  const others = problems
    .filter((x) => !Object.values(SALE_PROBLEMS).some((p) => sameSentence(x, p)))
    .map((x, i) => ({ key: `other-${i}`, label: x, done: false }))
  return [...known, ...others]
}

/** "Worth adding": recommended, never required. */
export function worthAdding(photoCount: number, description: string): ChecklistItem[] {
  return [
    {
      key: 'photo',
      label: 'At least one photo.',
      detail: 'Products with a photo sell; without one, families see a plain tile.',
      done: photoCount > 0,
    },
    { key: 'description', label: 'A description with how the sizes run', done: description.trim().length > 0 },
  ]
}

// ─── Tax and who can order ───────────────────────────────────────────

/**
 * The product's tax picker: "No tax", the shop's live rates, and a removed
 * rate only when it is the one chosen ("HST 13% (removed)"). Without the
 * shop's rates (they didn't load), only the product's own.
 */
export function productTaxChoices(
  liveRates: readonly ShopTaxRate[] | null,
  chosenId: string | null,
  chosenTax: ShopProductTax | null,
): RateChoice[] {
  if (liveRates === null) {
    const own = chosenId && chosenTax ? [{ taxRateId: chosenId, name: chosenTax.name, rateMilli: chosenTax.rateMilli, archived: chosenTax.archived }] : []
    return rateChoices(own.filter((r) => !r.archived), chosenId, chosenTax)
  }
  return rateChoices(liveRates.map((r) => ({ ...r, archived: false })), chosenId, chosenTax)
}

export const taxModeHint = (mode: TaxMode): string =>
  mode === 'included' ? 'Prices include tax. That’s set for the whole shop in Shop settings.' : 'Tax is added on top of the price. That’s set for the whole shop in Shop settings.'

export const SHOP_WHO_LABELS: Record<ShopWhoCanOrder, string> = {
  anyone: 'Anyone with the link',
  families: 'Signed-in families only',
}

/** The product's "Who can order" choices, the first naming the shop's own setting when it is known. */
export function productWhoChoices(shopSetting: ShopWhoCanOrder | null): { value: ProductWhoCanOrder; label: string }[] {
  const same = shopSetting ? `Same as the shop (${SHOP_WHO_LABELS[shopSetting].toLowerCase()})` : 'Same as the shop'
  return [
    { value: 'shop', label: same },
    { value: 'families', label: 'Signed-in families only' },
  ]
}

// ─── Photos ──────────────────────────────────────────────────────────

const PHOTO_EXTENSIONS = /\.(jpe?g|png|webp)$/i

/** Why a file can't be a product photo, or null. The server reads the file itself and decides. */
export function photoFileProblem(file: { type: string; size: number; name?: string }): string | null {
  const typeOk = file.type ? PHOTO_TYPES.includes(file.type.toLowerCase()) : PHOTO_EXTENSIONS.test(file.name ?? '')
  if (!typeOk) return PHOTO_TYPE
  if (file.size > MAX_PHOTO_BYTES) return PHOTO_TOO_BIG
  return null
}

/**
 * Which of the chosen files to upload, and which to turn away and why, given
 * how many photos the product has or is already uploading.
 */
export function planPhotoUploads<T extends { type: string; size: number; name?: string }>(
  files: readonly T[],
  taken: number,
): { accepted: T[]; refused: { file: T; message: string }[] } {
  const accepted: T[] = []
  const refused: { file: T; message: string }[] = []
  for (const file of files) {
    const problem = photoFileProblem(file)
    if (problem) refused.push({ file, message: problem })
    else if (taken + accepted.length >= MAX_PHOTOS) refused.push({ file, message: PHOTO_LIMIT })
    else accepted.push(file)
  }
  return { accepted, refused }
}

export const altProblem = (alt: string): string | null =>
  alt.trim().length > ALT_MAX ? `Keep it to ${ALT_MAX} characters.` : null

/** "4.2 MB", "820 KB". */
export function fileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

// ─── The shop's banner (slice 5) ─────────────────────────────────────

/** What the office is told about the banner's shape. */
export const BANNER_HINT = 'A wide picture works best, about 1800 by 600.'
/** Ours: the upload never got an answer. */
export const BANNER_UPLOAD_FAILED = 'The picture didn’t upload. Check your connection and try again.'

/**
 * The one file to upload as the banner from what was chosen or dropped (the
 * first), or why it can't be. The same checks as a product photo; the server
 * reads the file itself and decides.
 */
export function planBannerUpload<T extends { type: string; size: number; name?: string }>(files: readonly T[]): { file: T | null; problem: string | null } {
  const file = files[0]
  if (!file) return { file: null, problem: null }
  const problem = photoFileProblem(file)
  return problem ? { file: null, problem } : { file, problem: null }
}

// ─── Reordering lists that are shown in part ─────────────────────────

/**
 * Moves one item past its neighbour among the items `inGroup` keeps (the
 * Products tab being looked at), leaving every other item where it was.
 * Null when it can't move that way.
 */
export function moveWithinGroup<T>(all: readonly T[], idOf: (t: T) => string, id: string, delta: -1 | 1, inGroup: (t: T) => boolean): T[] | null {
  const group = all.filter(inGroup)
  const at = group.findIndex((t) => idOf(t) === id)
  const other = group[at + delta]
  if (at < 0 || !other) return null
  const a = all.findIndex((t) => idOf(t) === id)
  const b = all.indexOf(other)
  const copy = [...all]
  ;[copy[a], copy[b]] = [copy[b], copy[a]]
  return copy
}

// ─── Categories ──────────────────────────────────────────────────────

/** What's wrong with a category's name, or null. Mirrors the server; it decides. */
export function categoryNameProblem(name: string, categories: readonly Pick<ShopCategory, 'categoryId' | 'name'>[], editingId: string | null = null): string | null {
  const n = name.trim()
  if (!n) return 'Give the category a name.'
  if (n.length > CATEGORY_NAME_MAX) return `Keep the name to ${CATEGORY_NAME_MAX} characters.`
  const twin = categories.find((c) => c.categoryId !== editingId && c.name.trim().toLowerCase() === n.toLowerCase())
  return twin ? `You already have a category called ${twin.name}` : null
}

/** The category of that name, whatever its case (to pick one just added). */
export const findCategoryByName = <T extends Pick<ShopCategory, 'name'>>(categories: readonly T[], name: string): T | undefined =>
  categories.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())

/** "No products", "1 product", "3 products". */
export const productCountLabel = (n: number): string => countLabel(n, 'product', 'products', 'No products')

// ─── Products: search ────────────────────────────────────────────────

/** The Products page's search: every word must be in the name, category or a size. */
export function productMatches(p: Pick<ShopProduct, 'name' | 'categoryName' | 'variants'>, q: string): boolean {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = [p.name, p.categoryName ?? '', ...p.variants.map((v) => v.label)].join(' ').toLowerCase()
  return words.every((w) => text.includes(w))
}

// ─── Shop settings: the page's draft ─────────────────────────────────

export interface SettingsDraft {
  name: string
  intro: string
  /** What families see in place of the products while the shop is closed. */
  closedMessage: string
  whoCanOrder: ShopWhoCanOrder
  offerPickup: boolean
  offerSendHome: boolean
  pickupNote: string
  allowOffline: boolean
  holdDaysText: string
  notifyMode: ShopNotifyMode
  /** The extra addresses as typed, separated by commas, spaces or new lines. */
  emailsText: string
  taxMode: TaxMode
  /** "Email us when a size is running low". */
  lowStockAlerts: boolean
  /** "when it has [3] or fewer left", as typed. */
  lowStockAtText: string
}

export type SettingsField = keyof SettingsDraft

/** A school's low-stock settings, with the defaults an older answer leaves out. */
export const lowStockSettings = (s: Pick<ShopSettings, 'lowStockAlerts' | 'lowStockAt'>): { alerts: boolean; at: number } => ({
  alerts: s.lowStockAlerts ?? true,
  at: lowMark(s.lowStockAt),
})

export const LOW_STOCK_AT_PROBLEM = 'Choose a number from 1 to 50.'

export const settingsDraftFrom = (s: ShopSettings): SettingsDraft => ({
  name: s.name ?? '',
  intro: s.intro ?? '',
  closedMessage: s.closedMessage ?? '',
  whoCanOrder: s.whoCanOrder,
  offerPickup: s.offerPickup,
  offerSendHome: s.offerSendHome,
  pickupNote: s.pickupNote ?? '',
  allowOffline: s.allowOffline,
  holdDaysText: String(s.holdDays),
  notifyMode: s.notifyMode,
  emailsText: s.notifyExtraEmails.join(', '),
  taxMode: s.taxMode,
  lowStockAlerts: lowStockSettings(s).alerts,
  lowStockAtText: String(lowStockSettings(s).at),
})

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/

/** The addresses typed, lower-cased and once each, and the first that isn't an address. */
export function parseEmailList(text: string): { emails: string[]; bad: string | null } {
  const parts = text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
  const emails: string[] = []
  let bad: string | null = null
  for (const part of parts) {
    if (!EMAIL.test(part)) {
      bad = bad ?? part
      continue
    }
    const lower = part.toLowerCase()
    if (!emails.includes(lower)) emails.push(lower)
  }
  return { emails, bad }
}

/** What to fix before the settings can be saved, beside each field. Mirrors the server; it decides. */
export function settingsProblems(d: SettingsDraft): Partial<Record<SettingsField, string>> {
  const problems: Partial<Record<SettingsField, string>> = {}
  if (d.name.trim().length > SHOP_NAME_MAX) problems.name = `Keep the name to ${SHOP_NAME_MAX} characters.`
  if (d.intro.trim().length > SHOP_TEXT_MAX) problems.intro = 'Keep it to 1,000 characters.'
  if (d.closedMessage.trim().length > SHOP_TEXT_MAX) problems.closedMessage = 'Keep it to 1,000 characters.'
  if (d.pickupNote.trim().length > SHOP_TEXT_MAX) problems.pickupNote = 'Keep it to 1,000 characters.'
  if (!d.offerPickup && !d.offerSendHome) problems.offerPickup = GET_ORDER_PROBLEM
  const days = intKey(d.holdDaysText)
  if (!days || days.startsWith('?') || Number(days) < HOLD_DAYS_MIN || Number(days) > HOLD_DAYS_MAX) {
    problems.holdDaysText = 'Enter a number of days from 1 to 60.'
  }
  const { emails, bad } = parseEmailList(d.emailsText)
  if (bad) problems.emailsText = `“${bad}” isn’t an email address.`
  else if (emails.length > MAX_EXTRA_EMAILS) problems.emailsText = `Add up to ${MAX_EXTRA_EMAILS} addresses.`
  const mark = intKey(d.lowStockAtText)
  if (!mark || mark.startsWith('?') || Number(mark) < LOW_STOCK_AT_MIN || Number(mark) > LOW_STOCK_AT_MAX) {
    problems.lowStockAtText = LOW_STOCK_AT_PROBLEM
  }
  return problems
}

/** Only what changed, for PUT /shop/settings. Check settingsProblems first. */
export function settingsPatch(d: SettingsDraft, s: ShopSettings): ShopSettingsInput {
  const patch: ShopSettingsInput = {}
  if (orNull(d.name) !== (s.name ?? null)) patch.name = orNull(d.name)
  if (orNull(d.intro) !== (s.intro ?? null)) patch.intro = orNull(d.intro)
  if (orNull(d.closedMessage) !== (s.closedMessage ?? null)) patch.closedMessage = orNull(d.closedMessage)
  if (d.whoCanOrder !== s.whoCanOrder) patch.whoCanOrder = d.whoCanOrder
  if (d.offerPickup !== s.offerPickup) patch.offerPickup = d.offerPickup
  if (d.offerSendHome !== s.offerSendHome) patch.offerSendHome = d.offerSendHome
  if (orNull(d.pickupNote) !== (s.pickupNote ?? null)) patch.pickupNote = orNull(d.pickupNote)
  if (d.allowOffline !== s.allowOffline) patch.allowOffline = d.allowOffline
  const days = Number(intKey(d.holdDaysText))
  if (Number.isInteger(days) && days !== s.holdDays) patch.holdDays = days
  if (d.notifyMode !== s.notifyMode) patch.notifyMode = d.notifyMode
  const { emails } = parseEmailList(d.emailsText)
  if (emails.join(',') !== s.notifyExtraEmails.join(',')) patch.notifyExtraEmails = emails
  if (d.taxMode !== s.taxMode) patch.taxMode = d.taxMode
  const low = lowStockSettings(s)
  if (d.lowStockAlerts !== low.alerts) patch.lowStockAlerts = d.lowStockAlerts
  const mark = Number(intKey(d.lowStockAtText))
  if (Number.isInteger(mark) && mark !== low.at) patch.lowStockAt = mark
  return patch
}

/** Whether the settings differ from what's saved (an unreadable number or address counts as a change). */
export function settingsDirty(d: SettingsDraft, s: ShopSettings): boolean {
  const base = settingsDraftFrom(s)
  const key = (x: SettingsDraft) => {
    const { emails, bad } = parseEmailList(x.emailsText)
    return JSON.stringify([
      x.name.trim(), x.intro.trim(), x.closedMessage.trim(), x.whoCanOrder, x.offerPickup, x.offerSendHome, x.pickupNote.trim(),
      x.allowOffline, intKey(x.holdDaysText), x.notifyMode, bad ? `?${x.emailsText}` : emails, x.taxMode,
      x.lowStockAlerts, intKey(x.lowStockAtText),
    ])
  }
  return key(d) !== key(base)
}

/** Where a refused settings save's message belongs, or null to show it above the Save button. */
export function settingsErrorPlace(message: string, code?: string | null): SettingsField | null {
  const m = message.toLowerCase()
  if (code === 'NO_WAY_TO_PAY' || sameSentence(message, NO_WAY_TO_PAY)) return 'allowOffline'
  if (sameSentence(message, LOW_STOCK_AT_PROBLEM) || /1 to 50|running low|low stock|lowstock/.test(m)) return 'lowStockAtText'
  if (sameSentence(message, GET_ORDER_PROBLEM) || /get their order/.test(m)) return 'offerPickup'
  if (/closed message/.test(m)) return 'closedMessage'
  if (/e-?mail|address/.test(m)) return 'emailsText'
  if (/\bdays?\b|\bhold/.test(m)) return 'holdDaysText'
  if (/pickup|instructions/.test(m)) return 'pickupNote'
  if (/\bintro/.test(m)) return 'intro'
  if (/\bname\b/.test(m)) return 'name'
  return null
}

/** "Unpaid orders are held 7 days." */
export const holdDaysLine = (days: number): string => `Unpaid orders are held ${days} ${days === 1 ? 'day' : 'days'}.`

// ─── Opening the shop, and its link (slice 2) ────────────────────────

/** The server's reasons it can't open (409 CANT_OPEN, `data.problems`), in its order. */
export const OPEN_PROBLEMS = {
  products: 'Put at least one product on sale first.',
  payment: 'Your shop needs a way to be paid: connect Stripe, or allow paying at the office.',
} as const

/** 409 NO_WAY_TO_PAY: turning off paying at the office while open, with no cards. */
export const NO_WAY_TO_PAY = 'While the shop is open it needs a way to be paid. Connect Stripe first, or close the shop.'

/** Shown to families while closed when the office hasn't written its own message. */
export const DEFAULT_CLOSED_MESSAGE = 'The shop is closed right now. Please check back soon.'

/**
 * Why the shop can't open yet, as the server would say it, from what is
 * saved. Empty when it can. The server checks again when it's switched on.
 */
export function openProblems(s: Pick<ShopSettings, 'productsOnSale' | 'canTakeCards' | 'allowOffline'>): string[] {
  const problems: string[] = []
  if (!(s.productsOnSale > 0)) problems.push(OPEN_PROBLEMS.products)
  if (!s.canTakeCards && !s.allowOffline) problems.push(OPEN_PROBLEMS.payment)
  return problems
}

/** The problems a CANT_OPEN refusal carries, or its message alone. */
export function cantOpenProblems(err: { message: string; data?: unknown }): string[] {
  const list = (err.data as { problems?: unknown } | null | undefined)?.problems
  const problems = Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string' && p.trim().length > 0) : []
  return problems.length > 0 ? problems : [err.message]
}

/** A link as people read it: "schoolmule.ca/maple-grove/shop" (no https://, no trailing slash). */
export const linkLabel = (url: string): string => url.replace(/^https?:\/\//i, '').replace(/\/+$/, '')

/** A product's page in the shop: `<shop path>/<productId>`. */
export const productShopPath = (shopPath: string, productId: string): string =>
  `${shopPath.replace(/\/+$/, '')}/${encodeURIComponent(productId)}`

/** Why a product has no link to share: it's only in the shop while on sale. */
export const NOT_IN_SHOP_YET = 'It appears in your shop once it’s on sale.'

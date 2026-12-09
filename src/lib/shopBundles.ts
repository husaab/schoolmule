// School Shop, slice 7: bundles. One price for several of the school's
// products ("Grade 1 starter kit: a polo, a kilt and an agenda, $70"), each
// item with its own choice. Pure, so the web and the app share it
// (shopBundles.test.ts). The server checks everything again and decides.
//
// A bundle is a product with `kind: 'bundle'`: no options and no stock of
// its own, a list of items instead. Every new field may be missing from an
// older answer: a product without `kind` is an ordinary product, an order
// line without `kind` an ordinary item.
//
// Here: the words, the choice keys a cart line carries, the family's page
// (which items still need a choice, the saving, how many can go in the
// cart), the office's editor (the items' draft, the stock note, what the
// items cost on their own, the checklist), the Products list, and the order
// screens (a bundle's line with its items under it). This file imports no
// runtime value from shopCart.ts, which builds on it.

import { formatCents } from './paymentField'
import {
  LOW_STOCK_MAX,
  chooseLabel,
  countLabel,
  moveItem,
  normalizeOptions,
  productFacts,
  productMatches,
  stockToneAt,
  type ChecklistItem,
  type StockSummary,
} from './shop'
import { chosenVariant, firstUnchosen, startingChoices, type Choices } from './shopOptions'
import { joinAnd } from './shopLimits'
import { handedOverProgress } from './shopOrders'
import type { CartItem } from './shopCart'
import type {
  BundleChoice,
  BundleItem,
  BundleItemsInput,
  BundleRef,
  BundleTotal,
  ItemTotals,
  OrderLineKind,
  ProductOption,
  PublicBundleItem,
  PublicBundleVariant,
  PublicProduct,
  QuoteLine,
  QuotePart,
  ShopProduct,
  ShopProductStatus,
} from '@/services/types/shop'

// ─── What a bundle is ────────────────────────────────────────────────

/** Items in one bundle. */
export const BUNDLE_ITEMS_MIN = 1
export const BUNDLE_ITEMS_MAX = 12
/** How many of one item a bundle holds. */
export const ITEM_QUANTITY_MIN = 1
export const ITEM_QUANTITY_MAX = 10

/** A product is a bundle only when it says so: an older answer's products are ordinary ones. */
export const isBundle = (p: { kind?: string | null } | null | undefined): boolean => p?.kind === 'bundle'

/** An order line's kind: an older answer's lines are ordinary items. */
export const lineKindOf = (l: { kind?: OrderLineKind | string | null }): OrderLineKind =>
  l.kind === 'bundle' || l.kind === 'part' ? l.kind : 'item'

export const isBundleLine = (l: { kind?: OrderLineKind | string | null }): boolean => lineKindOf(l) === 'bundle'
export const isPartLine = (l: { kind?: OrderLineKind | string | null }): boolean => lineKindOf(l) === 'part'

// ─── The words ───────────────────────────────────────────────────────

export const BUNDLE_WORD = 'Bundle'
/** 400 on PUT …/items. */
export const NESTED_BUNDLE = 'A bundle can’t contain another bundle.'
export const archivedItemRefusal = (name: string): string => `${name} is archived. Restore it first.`
export const itemTwiceRefusal = (name: string): string => `Add ${name} once and set how many.`
/** Ours: saving with every item taken out (the server needs 1 to 12). */
export const NO_ITEMS = 'A bundle needs at least one item. Add one, or archive the bundle.'
export const TOO_MANY_ITEMS = `A bundle can have up to ${BUNDLE_ITEMS_MAX} items.`
export const ITEM_QUANTITY_PROBLEM = `Each item can be from ${ITEM_QUANTITY_MIN} to ${ITEM_QUANTITY_MAX}.`
/** The editor's line where an ordinary product has its stock. */
export const STOCK_FROM_ITEMS = 'A bundle has no stock of its own: each item’s comes from its product.'

/** A bundle's saleProblems, in the server's words. */
export const BUNDLE_SALE_PROBLEMS = {
  price: 'Give it a price.',
  items: 'Add at least one item.',
} as const
export const itemArchivedProblem = (name: string): string => `${name} is archived. Restore it or take it out.`
export const itemNothingProblem = (name: string): string => `${name} has nothing that can be chosen.`
const ITEM_PROBLEM = /( is archived\. Restore it or take it out| has nothing that can be chosen)\.?$/i

/** "Save $12.00", or null when there is no saving. */
export const savingLabel = (cents: number | null | undefined): string | null =>
  typeof cents === 'number' && cents > 0 ? `Save ${formatCents(cents)}` : null

/** "3 items", "1 item", "No items". */
export const itemCountLabel = (n: number): string => countLabel(n, 'item', 'items', 'No items')

// ─── Choice keys: what makes two cart lines of a bundle different ─────

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

/** The same choices always give the same text, whatever their order. */
export const choiceKey = (choices: readonly BundleChoice[] | null | undefined): string =>
  (choices ?? []).map((c) => `${c.itemId}:${c.variantId}`).sort().join(',')

/** Whatever was stored as choices: valid ids only, one per item, in item-id order; undefined when there are none. */
export function cleanChoices(raw: unknown): BundleChoice[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const byItem = new Map<string, string>()
  for (const c of raw) {
    if (!c || typeof c !== 'object') continue
    const { itemId, variantId } = c as { itemId?: unknown; variantId?: unknown }
    if (typeof itemId !== 'string' || typeof variantId !== 'string' || !ID_RE.test(itemId) || !ID_RE.test(variantId)) continue
    if (!byItem.has(itemId)) byItem.set(itemId, variantId)
  }
  if (byItem.size === 0) return undefined
  return [...byItem.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([itemId, variantId]) => ({ itemId, variantId }))
}

/** The choices a bundle's quote line stands for: each part that names its combination. */
export const partsChoices = (parts: readonly Pick<QuotePart, 'itemId' | 'variantId'>[] | null | undefined): BundleChoice[] =>
  (parts ?? []).filter((p): p is { itemId: string; variantId: string } => typeof p.variantId === 'string' && p.variantId.length > 0).map((p) => ({ itemId: p.itemId, variantId: p.variantId }))

// ─── The family's page: choosing each item ───────────────────────────

/** Each item's choices on the bundle's page, by itemId (one value per option, null while not chosen). */
export type ItemPicks = Record<string, Choices>

/** A combination an item can be chosen in: in stock for one bundle. */
export const canChooseItemVariant = (v: Pick<PublicBundleVariant, 'stock'>): boolean => v.stock !== 'out'
export const isSoldOutItemVariant = (v: Pick<PublicBundleVariant, 'stock'>): boolean => v.stock === 'out'

/**
 * Whether the family chooses something for this item. The server sends no
 * options for an item without any, or with only one combination that can be
 * chosen (it takes that one when the cart leaves it out).
 */
export const needsChoice = (item: Pick<PublicBundleItem, 'options'>): boolean => item.options.length > 0

/** An item with nothing to choose: its one combination (the one that can be had, when the server sends more). */
const onlyVariant = (item: PublicBundleItem): PublicBundleVariant | null => item.variants.find(canChooseItemVariant) ?? item.variants[0] ?? null

/**
 * Where a bundle's page starts: each item on its only combination that can
 * be chosen, else with what has only one way to go chosen; and when the
 * family comes back to change a cart line, on that line's choices (where they
 * can still be chosen).
 */
export function startingPicks(items: readonly PublicBundleItem[], from: readonly BundleChoice[] = []): ItemPicks {
  const picks: ItemPicks = {}
  for (const item of items) {
    if (!needsChoice(item)) continue
    const was = from.find((c) => c.itemId === item.itemId)
    const v = was ? item.variants.find((x) => x.variantId === was.variantId) : null
    picks[item.itemId] = v && canChooseItemVariant(v)
      ? item.options.map((_, i) => v.optionValues[i] ?? null)
      : startingChoices(item.options, item.variants, canChooseItemVariant)
  }
  return picks
}

/** An item's combination as chosen: the only one for an item without options; null while not chosen. */
export function chosenItemVariant(item: PublicBundleItem, picks: ItemPicks): PublicBundleVariant | null {
  if (!needsChoice(item)) return onlyVariant(item)
  return chosenVariant(item.variants, picks[item.itemId] ?? item.options.map(() => null))
}

/** The items still to choose, in order. */
export const itemsToChoose = (items: readonly PublicBundleItem[], picks: ItemPicks): PublicBundleItem[] =>
  items.filter((item) => needsChoice(item) && !chosenItemVariant(item, picks))

/** "Choose a size for Polo shirt": the first of its options still to choose. */
export function chooseItemLabel(item: Pick<PublicBundleItem, 'name' | 'options' | 'itemId'>, picks: ItemPicks): string {
  const choices = picks[item.itemId] ?? item.options.map(() => null)
  const at = Math.max(0, firstUnchosen(choices))
  return `${chooseLabel(item.options[at]?.name ?? 'Size')} for ${item.name}`
}

/**
 * The choices to send once every item that asks for one is chosen; null
 * until then. An item with nothing to choose never holds it up: its one
 * combination goes too when the page knows it, else the server takes it.
 */
export function bundleChoices(items: readonly PublicBundleItem[], picks: ItemPicks): BundleChoice[] | null {
  const out: BundleChoice[] = []
  for (const item of items) {
    const v = chosenItemVariant(item, picks)
    if (!v) {
      if (needsChoice(item)) return null
      continue
    }
    out.push({ itemId: item.itemId, variantId: v.variantId })
  }
  return out
}

/**
 * "Sold out", "Only 2 left", "Only enough for 2 bundles", or null. An item's
 * `left` is how many bundles it makes (sent only when low), so an item that
 * comes more than once in a bundle says it in bundles. Never above 3.
 */
export function itemStockNote(v: Pick<PublicBundleVariant, 'stock' | 'left'> | null | undefined, perBundle = 1): string | null {
  if (!v) return null
  if (v.stock === 'out') return 'Sold out'
  if (v.stock !== 'low') return null
  if (!(typeof v.left === 'number' && v.left >= 1 && v.left <= 3)) return 'Only a few left'
  return perBundle > 1 ? `Only enough for ${v.left} ${v.left === 1 ? 'bundle' : 'bundles'}` : `Only ${v.left} left`
}

/**
 * How many more of this bundle, with these choices, can go in the cart: the
 * bundle's own most (its one variant's), less what the cart has of it; and
 * for an item that is low, the bundles it makes (`left`), less this line's.
 */
export function bundleRoom(product: Pick<PublicProduct, 'variants' | 'items'>, choices: readonly BundleChoice[] | null, cart: readonly CartItem[]): number {
  const own = product.variants[0]
  if (!own) return 0
  const inCart = cart.reduce((sum, i) => (i.variantId === own.variantId ? sum + i.quantity : sum), 0)
  let room = Math.max(0, own.maxQuantity - inCart)
  if (!choices) return room
  const key = choiceKey(choices)
  const sameLine = cart.reduce((sum, i) => (i.variantId === own.variantId && choiceKey(i.choices) === key ? sum + i.quantity : sum), 0)
  for (const item of product.items ?? []) {
    const c = choices.find((x) => x.itemId === item.itemId)
    const v = c ? item.variants.find((x) => x.variantId === c.variantId) : null
    if (!v) continue
    if (v.stock === 'out') return 0
    if (v.stock === 'low' && typeof v.left === 'number' && v.left > 0) {
      room = Math.min(room, Math.max(0, v.left - sameLine))
    }
  }
  return room
}

/** What a bundle's card says under its name: the office's note, else what's in it ("Polo shirt × 2, Kilt and Agenda"). */
export function bundleSubtitle(p: { availabilityNote?: string | null; items?: readonly { name: string; quantity: number }[] }): string {
  if (p.availabilityNote) return p.availabilityNote
  const names = (p.items ?? []).map((i) => (i.quantity > 1 ? `${i.name} × ${i.quantity}` : i.name))
  return names.length ? joinAnd(names) : itemCountLabel(0)
}

/** Its items' photos, for a bundle without a photo of its own (its card and page show these instead). */
export const itemThumbs = (p: Pick<PublicProduct, 'items'>, most = 4): string[] =>
  (p.items ?? []).map((i) => i.thumbUrl).filter((u): u is string => Boolean(u)).slice(0, most)

// ─── A bundle line's items, and its summary ─────────────────────────

/** What estimating a bundle's line needs of each item (the storefront's and the counter's both fit). */
export interface PartSource {
  itemId: string
  name: string
  quantity: number
  options: readonly ProductOption[]
  variants: readonly { variantId: string; label: string }[]
}

/**
 * A bundle line's items before the server answers: each with its chosen
 * combination (an item without options its only one), the count of it in
 * this many bundles, and no problem (problems come only from the server).
 */
export function estimateParts(items: readonly PartSource[], choices: readonly BundleChoice[] | null | undefined, bundles: number): QuotePart[] {
  return items.map((item) => {
    const c = (choices ?? []).find((x) => x.itemId === item.itemId)
    // Nothing to choose: its one combination (the one in stock, when more are sent).
    const only = item.options.length === 0 ? item.variants.find((x) => (x as { stock?: string }).stock !== 'out') ?? item.variants[0] ?? null : null
    const v = c ? item.variants.find((x) => x.variantId === c.variantId) : only
    return {
      itemId: item.itemId,
      name: item.name,
      label: v && item.options.length > 0 ? v.label : null,
      quantity: item.quantity * Math.max(0, bundles),
      variantId: v?.variantId ?? null,
      problem: null,
    }
  })
}

/** How many of an item one bundle holds, from its part on a line of `bundles` bundles. */
export const perBundle = (partQuantity: number, bundles: number): number =>
  bundles > 0 && partQuantity % bundles === 0 ? partQuantity / bundles : partQuantity

/** "Polo shirt × 2 · Youth M", "Kilt · 8", "Agenda": one item, as many as one bundle holds. */
export function partLabel(part: { name: string; label?: string | null; sizeLabel?: string | null; quantity: number }, bundles = 1): string {
  const each = perBundle(part.quantity, bundles)
  const size = part.label ?? part.sizeLabel ?? null
  return [`${part.name}${each > 1 ? ` × ${each}` : ''}`, size].filter(Boolean).join(' · ')
}

/** "Polo shirt · Youth M, Kilt · 8, Agenda". */
export const partsSummary = (parts: readonly { name: string; label?: string | null; sizeLabel?: string | null; quantity: number }[], bundles = 1): string =>
  parts.map((p) => partLabel(p, bundles)).join(', ')

/** "Grade 1 starter kit (Polo shirt · Youth M, Kilt · 8, Agenda)". */
export const bundleSummary = (name: string, parts: readonly { name: string; label?: string | null; sizeLabel?: string | null; quantity: number }[], bundles = 1): string =>
  parts.length ? `${name} (${partsSummary(parts, bundles)})` : name

/** A cart line is a bundle's: the server says so, or it carries choices or parts. */
export const isBundleQuoteLine = (line: Pick<QuoteLine, 'kind' | 'parts'>): boolean => line.kind === 'bundle' || (Array.isArray(line.parts) && line.parts.length > 0)

/** A bundle line's items, in the bundle's order, each with its own problem (none on an older answer). */
export const quoteParts = (line: Pick<QuoteLine, 'parts'>): QuotePart[] => (Array.isArray(line.parts) ? line.parts : [])

/** Where "Choose again" goes: the bundle's page, starting from this cart line's choices, to change them. */
export const changeChoicesHref = (productHref: string, lineKey: string): string => `${productHref}?change=${encodeURIComponent(lineKey)}`

// ─── The office's editor: the items ──────────────────────────────────

export interface BundleItemDraft {
  /** The itemId, or a made-up key for one not saved yet. */
  key: string
  itemId: string | null
  productId: string
  name: string
  thumbUrl: string | null
  quantity: number
  status: ShopProductStatus
  options: ProductOption[]
  combinations: number
  stockLine: string
}

export interface ItemsDraft {
  items: BundleItemDraft[]
}

let seq = 0
const newKey = () => `item-${++seq}`

const draftOf = (i: BundleItem): BundleItemDraft => ({
  key: i.itemId,
  itemId: i.itemId,
  productId: i.productId,
  name: i.name,
  thumbUrl: i.thumbUrl,
  quantity: i.quantity,
  status: i.status,
  options: Array.isArray(i.options) ? i.options : [],
  combinations: typeof i.combinations === 'number' ? i.combinations : 0,
  stockLine: i.stockLine ?? '',
})

export const itemsDraftFrom = (p: Pick<ShopProduct, 'items'>): ItemsDraft => ({ items: (p.items ?? []).map(draftOf) })

const clampQuantity = (n: number): number =>
  Math.max(ITEM_QUANTITY_MIN, Math.min(ITEM_QUANTITY_MAX, Number.isFinite(n) ? Math.round(n) : ITEM_QUANTITY_MIN))

/** A product as a bundle's item, the way the server would describe it (for one just added, before a save). */
export function bundleItemFrom(product: ShopProduct, quantity = 1, lowAt: number = LOW_STOCK_MAX): Omit<BundleItem, 'itemId'> {
  const { options, variants } = normalizeOptions(product)
  const shown = variants.filter((v) => !v.hidden)
  return {
    productId: product.productId,
    name: product.name,
    thumbUrl: product.images[0]?.thumbUrl ?? null,
    quantity,
    status: product.status,
    // Nothing to choose with one combination (as the server sends it).
    options: shown.length <= 1 ? [] : options.map((o, i) => ({ name: o.name, values: o.values.filter((value) => shown.some((v) => v.optionValues[i] === value)) })).filter((o) => o.values.length > 0),
    combinations: shown.length,
    stockLine: itemStockLine(product, quantity, lowAt),
  }
}

export interface ItemsAddResult {
  draft: ItemsDraft
  refused: string | null
}

/** Adds a product as an item (one of it). Not a bundle, not archived, not twice, not past 12: the server's rules. */
export function addBundleItem(d: ItemsDraft, product: ShopProduct, lowAt: number = LOW_STOCK_MAX): ItemsAddResult {
  if (isBundle(product)) return { draft: d, refused: NESTED_BUNDLE }
  if (product.status === 'archived') return { draft: d, refused: archivedItemRefusal(product.name) }
  if (d.items.some((i) => i.productId === product.productId)) return { draft: d, refused: itemTwiceRefusal(product.name) }
  if (d.items.length >= BUNDLE_ITEMS_MAX) return { draft: d, refused: TOO_MANY_ITEMS }
  const key = newKey()
  return { draft: { items: [...d.items, { key, itemId: null, ...bundleItemFrom(product, 1, lowAt) }] }, refused: null }
}

export const setBundleItemQuantity = (d: ItemsDraft, key: string, quantity: number): ItemsDraft => ({
  items: d.items.map((i) => (i.key === key ? { ...i, quantity: clampQuantity(quantity) } : i)),
})

export const moveBundleItem = (d: ItemsDraft, key: string, delta: -1 | 1): ItemsDraft => ({
  items: moveItem(d.items, d.items.findIndex((i) => i.key === key), delta),
})

export const removeBundleItem = (d: ItemsDraft, key: string): ItemsDraft => ({ items: d.items.filter((i) => i.key !== key) })

/** What to fix before the items can be saved, or null. Mirrors the server; it decides. */
export function itemsProblem(d: ItemsDraft): string | null {
  if (d.items.length < BUNDLE_ITEMS_MIN) return NO_ITEMS
  if (d.items.length > BUNDLE_ITEMS_MAX) return TOO_MANY_ITEMS
  const seen = new Set<string>()
  for (const i of d.items) {
    if (seen.has(i.productId)) return itemTwiceRefusal(i.name)
    seen.add(i.productId)
    if (!Number.isInteger(i.quantity) || i.quantity < ITEM_QUANTITY_MIN || i.quantity > ITEM_QUANTITY_MAX) return ITEM_QUANTITY_PROBLEM
  }
  return null
}

/** The body of PUT …/items. Check itemsProblem first. */
export const itemsPayload = (d: ItemsDraft): BundleItemsInput => ({
  items: d.items.map((i) => ({ ...(i.itemId ? { itemId: i.itemId } : {}), productId: i.productId, quantity: i.quantity })),
})

const itemsKey = (d: ItemsDraft): string => JSON.stringify(d.items.map((i) => [i.itemId, i.productId, i.quantity]))

/** Whether the items differ from what's saved (which, how many, and their order). */
export const itemsDirty = (d: ItemsDraft, p: Pick<ShopProduct, 'items'>): boolean => itemsKey(d) !== itemsKey(itemsDraftFrom(p))

/**
 * "Add an item": the school's products that can go in a bundle (never a
 * bundle, never archived, never this one), matching every word typed, each
 * marked when it is in the bundle already.
 */
export function itemChoices(products: readonly ShopProduct[], d: ItemsDraft, bundleId: string, q = ''): { product: ShopProduct; added: boolean }[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return products
    .filter((p) => p.productId !== bundleId && !isBundle(p) && p.status !== 'archived')
    .filter((p) => words.every((w) => `${p.name} ${p.categoryName ?? ''}`.toLowerCase().includes(w)))
    .map((product) => ({ product, added: d.items.some((i) => i.productId === product.productId) }))
}

/** "Choose: Size (5)", "Choose: Size and Colour (12)", or "Nothing to choose": what the family will choose for an item. */
export function itemChoiceLine(i: Pick<BundleItemDraft, 'options' | 'combinations'>): string {
  if (i.options.length === 0) return i.combinations === 0 ? 'Nothing can be chosen' : 'Nothing to choose'
  const names = joinAnd(i.options.map((o) => o.name))
  return `They choose: ${names} · ${i.combinations} ${i.combinations === 1 ? 'choice' : 'choices'}`
}

/**
 * The stock note beside an item, judged for how many of it one bundle
 * holds: "Not counted", "Youth M sold out · 3 others low", "Sold out", "4
 * left", "All in stock". Hidden combinations don't count.
 */
export function itemStockLine(p: Pick<ShopProduct, 'variants' | 'options' | 'hasSizes'>, quantity = 1, lowAt: number = LOW_STOCK_MAX): string {
  const visible = p.variants.filter((v) => !v.hidden)
  if (visible.length === 0) return 'Nothing can be chosen'
  const counted = visible.filter((v) => v.stockQty !== null)
  if (counted.length === 0) return 'Not counted'
  const need = Math.max(1, quantity)
  const out = counted.filter((v) => (v.stockQty as number) < need)
  const low = counted.filter((v) => (v.stockQty as number) >= need && stockToneAt(v.stockQty, lowAt) === 'low')
  if (normalizeOptions(p).options.length === 0) {
    const qty = counted[0].stockQty as number
    if (qty < need) return 'Sold out'
    return stockToneAt(qty, lowAt) === 'low' ? `${qty} left` : 'In stock'
  }
  // A size that is only a number reads with its option's name: "Size 6", not "6".
  const options = normalizeOptions(p).options
  const named = (label: string) => (options.length === 1 && /^\d/.test(label.trim()) ? `${options[0].name} ${label}` : label)
  const parts: string[] = []
  if (out.length === 1) parts.push(`${named(out[0].label)} sold out`)
  else if (out.length > 1) parts.push(`${out.length} sold out`)
  if (low.length > 0) {
    if (out.length > 0) parts.push(`${low.length} ${low.length === 1 ? 'other' : 'others'} low`)
    else parts.push(low.length === 1 ? `${named(low[0].label)} low` : `${low.length} low`)
  }
  return parts.length ? parts.join(' · ') : 'All in stock'
}

/** How a stock note reads: sold out (rose), low (amber), or fine. */
export const stockLineTone = (line: string): 'out' | 'low' | null =>
  /sold out|nothing can be chosen/i.test(line) ? 'out' : /\blow\b|\bleft\b/i.test(line) ? 'low' : null

// ─── The price: what the items cost on their own, and the saving ─────

/** An item's cheapest combination that could be chosen (not hidden, with a price), or null. */
export function cheapestPrice(p: Pick<ShopProduct, 'variants' | 'priceCents'>): number | null {
  const prices = p.variants
    .filter((v) => !v.hidden)
    .map((v) => (typeof v.effectivePriceCents === 'number' ? v.effectivePriceCents : typeof v.priceCents === 'number' ? v.priceCents : p.priceCents))
    .filter((c): c is number => typeof c === 'number')
  return prices.length ? Math.min(...prices) : null
}

export interface ItemsCost {
  /** The items bought on their own, each at its cheapest; null when one has no price (or isn't known). */
  cents: number | null
  /** The items without a price of their own. */
  unpriced: string[]
}

/** What the items would cost bought on their own (the saving's other half). */
export function itemsCost(items: readonly Pick<BundleItemDraft, 'productId' | 'name' | 'quantity'>[], products: readonly ShopProduct[]): ItemsCost {
  let cents = 0
  let known = true
  const unpriced: string[] = []
  for (const i of items) {
    const p = products.find((x) => x.productId === i.productId)
    // A product that isn't in the list (it didn't load) says nothing: only one we can see has "no price".
    if (!p) { known = false; continue }
    const each = cheapestPrice(p)
    if (each === null) unpriced.push(i.name)
    else cents += each * i.quantity
  }
  return { cents: items.length > 0 && known && unpriced.length === 0 ? cents : null, unpriced }
}

/** The saving: what the items cost on their own less the bundle's price, when that is more than nothing. */
export const bundleSaving = (priceCents: number | null | undefined, cost: Pick<ItemsCost, 'cents'>): number | null =>
  typeof priceCents === 'number' && typeof cost.cents === 'number' && cost.cents > priceCents ? cost.cents - priceCents : null

/**
 * The line under a bundle's price: "On their own the items cost $82.00.
 * Families save $12.00.", or why there is no saving to show.
 */
export function priceLine(priceCents: number | null | undefined, cost: ItemsCost): string | null {
  if (cost.unpriced.length > 0) {
    const one = cost.unpriced.length === 1
    return `${joinAnd(cost.unpriced)} ${one ? 'has' : 'have'} no price of ${one ? 'its' : 'their'} own, so no saving is shown.`
  }
  if (cost.cents === null) return null
  const alone = `On their own the items cost ${formatCents(cost.cents)}.`
  if (typeof priceCents !== 'number') return alone
  const saving = bundleSaving(priceCents, cost)
  return saving ? `${alone} Families save ${formatCents(saving)}.` : `${alone} The bundle doesn’t cost less, so no saving is shown.`
}

// ─── Before a bundle can go on sale ──────────────────────────────────

const sameSentence = (a: string, b: string): boolean => {
  const clean = (s: string) => s.trim().replace(/[’‘]/g, "'").replace(/\.$/, '').toLowerCase()
  return clean(a) === clean(b)
}

const PAYMENT_PROBLEM = 'Your shop needs a way to be paid: connect Stripe, or allow paying at the office in Shop settings.'

/**
 * A bundle's "Before it can go on sale", from its saleProblems: a name, a
 * price, at least one item, every item can be chosen (its problems named
 * under it), and a way to be paid. A problem this list doesn't know shows as
 * its own unticked line.
 */
export function bundleChecklist(problems: readonly string[]): ChecklistItem[] {
  const has = (p: string) => problems.some((x) => sameSentence(x, p))
  const itemProblems = problems.filter((x) => ITEM_PROBLEM.test(x.trim()))
  const known: ChecklistItem[] = [
    { key: 'name', label: 'A name', done: true },
    { key: 'price', label: 'A price of at least $0.50', done: !has(BUNDLE_SALE_PROBLEMS.price) },
    { key: 'items', label: 'At least one item', done: !has(BUNDLE_SALE_PROBLEMS.items) },
    { key: 'choosable', label: 'Every item can be chosen', detail: itemProblems.join(' '), done: itemProblems.length === 0 },
    { key: 'payment', label: 'A way to be paid.', detail: 'Connect Stripe, or allow paying at the office in Shop settings.', done: !has(PAYMENT_PROBLEM) },
  ]
  const others = problems
    .filter((x) => !ITEM_PROBLEM.test(x.trim()) && !sameSentence(x, BUNDLE_SALE_PROBLEMS.price) && !sameSentence(x, BUNDLE_SALE_PROBLEMS.items) && !sameSentence(x, PAYMENT_PROBLEM))
    .map((x, i) => ({ key: `other-${i}`, label: x, done: false }))
  return [...known, ...others]
}

/** "Worth adding" for a bundle: recommended, never required. */
export function bundleWorthAdding(photoCount: number, description: string): ChecklistItem[] {
  return [
    { key: 'photo', label: 'A photo of the whole bundle.', detail: 'Without one, families see its items’ photos.', done: photoCount > 0 },
    { key: 'description', label: 'A description: who it’s for, what’s in it', done: description.trim().length > 0 },
  ]
}

// ─── Products: the list ──────────────────────────────────────────────

/** "3 items · 1 photo" for a bundle, "7 sizes · 3 photos" for a product. */
export function productFactsOf(p: Pick<ShopProduct, 'hasSizes' | 'variants' | 'images' | 'options' | 'kind' | 'items'>): string {
  if (!isBundle(p)) return productFacts(p)
  return `${itemCountLabel((p.items ?? []).length)} · ${countLabel(p.images.length, 'photo')}`
}

/** The Products list's Stock cell for a bundle: its items that are sold out or low, else where its stock comes from. */
export function bundleStockSummary(items: readonly Pick<BundleItem, 'name' | 'stockLine'>[], maxChips = 3): StockSummary {
  const called = items
    .map((i) => ({ i, tone: stockLineTone(i.stockLine ?? '') }))
    .filter((x): x is { i: Pick<BundleItem, 'name' | 'stockLine'>; tone: 'out' | 'low' } => x.tone !== null)
    .sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'out' ? -1 : 1))
    // The item and its first note ("Polo shirt · Youth S sold out"): the editor has the rest.
    .map(({ i, tone }) => ({ label: `${i.name} · ${i.stockLine.split(' · ')[0]}`, tone }))
  if (called.length > 0) return { chips: called.slice(0, maxChips), more: Math.max(0, called.length - maxChips), text: null }
  return { chips: [], more: 0, text: items.length ? 'From its items' : '—' }
}

/** The Products page's search: a bundle also matches its items' names. */
export function productSearchMatches(p: Pick<ShopProduct, 'name' | 'categoryName' | 'variants' | 'items'>, q: string): boolean {
  if (productMatches(p, q)) return true
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0 || !(p.items ?? []).length) return false
  const text = [p.name, p.categoryName ?? '', ...(p.items ?? []).map((i) => i.name)].join(' ').toLowerCase()
  return words.every((w) => text.includes(w))
}

/** The Bundles filter beside the tabs, as the URL keeps it. */
export const BUNDLES_FILTER = 'bundles'

/** "In 2 bundles", "In 1 bundle": the quiet line on an ordinary product's editor (the names follow as links). */
export const inBundlesLabel = (refs: readonly BundleRef[] | null | undefined): string | null =>
  refs && refs.length > 0 ? `In ${refs.length} ${refs.length === 1 ? 'bundle' : 'bundles'}` : null

/** The bundles on sale that archiving this product takes off sale (they go back to drafts). */
export const bundlesGoingOffSale = (p: Pick<ShopProduct, 'inBundles'>): string[] =>
  (p.inBundles ?? []).filter((b) => b.status === 'active').map((b) => b.name)

/** The archive confirm's message, saying which bundles go back to drafts first. */
export function archiveMessage(p: Pick<ShopProduct, 'status' | 'inBundles'>): string {
  const head = `${p.status === 'active' ? 'It comes off sale and ' : 'It '}moves to Archived. Past orders keep it, and you can restore it to drafts later.`
  const off = bundlesGoingOffSale(p)
  if (off.length === 0) return head
  return `${head} ${joinAnd(off)} ${off.length === 1 ? 'goes' : 'go'} back to drafts too: ${off.length === 1 ? 'it' : 'they'} can’t be sold without it.`
}

/** The bundles the server says went back to drafts (`data.bundlesOffSale`), from whatever shape it answered. */
export function bundlesOffSaleOf(data: unknown): string[] {
  const list = data && typeof data === 'object' ? (data as { bundlesOffSale?: unknown }).bundlesOffSale : null
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : []
}

/** The product in a status answer: the data itself, or `data.product` should the server wrap it. */
export function productOf(data: unknown): ShopProduct {
  const wrapped = data && typeof data === 'object' ? (data as { product?: unknown }).product : null
  return (wrapped && typeof wrapped === 'object' && 'productId' in wrapped ? wrapped : data) as ShopProduct
}

/** The toast after archiving: "Polo shirt is archived. Grade 1 starter kit went back to drafts." */
export const archivedMessage = (name: string, offSale: readonly string[]): string =>
  offSale.length ? `${name} is archived. ${joinAnd(offSale)} went back to drafts.` : `${name} is archived`

// ─── The office's orders: a bundle's line and its items ──────────────

type LineLike = { lineId: string; kind?: OrderLineKind | null; parentLineId?: string | null }

/** Lines that count when handing over (and in "2 of 5 handed over"): items and a bundle's items, never the bundle's own line. */
export const countedLines = <L extends { kind?: OrderLineKind | null }>(lines: readonly L[]): L[] => lines.filter((l) => !isBundleLine(l))

export interface LineGroup<L> {
  line: L
  /** A bundle's items; [] for anything else. */
  parts: L[]
}

/**
 * The lines as the screens show them: each in the server's order, a bundle
 * with its items under it (by `parentLineId`; a part that names no bundle on
 * the list follows the bundle before it, or stands alone).
 */
export function groupLines<L extends LineLike>(lines: readonly L[]): LineGroup<L>[] {
  const bundles = new Map<string, LineGroup<L>>()
  for (const l of lines) if (isBundleLine(l)) bundles.set(l.lineId, { line: l, parts: [] })
  const out: LineGroup<L>[] = []
  let last: LineGroup<L> | null = null
  for (const l of lines) {
    if (isBundleLine(l)) {
      last = bundles.get(l.lineId) ?? null
      if (last) out.push(last)
      continue
    }
    if (isPartLine(l)) {
      const parent = (l.parentLineId && bundles.get(l.parentLineId)) || last
      if (parent) {
        parent.parts.push(l)
        continue
      }
    }
    last = null
    out.push({ line: l, parts: [] })
  }
  return out
}

/** The same for packing slips, whose lines may not carry ids: a part follows its bundle. */
export function groupSlipLines<L extends { kind?: OrderLineKind | null; parentLineId?: string | null; lineId?: string }>(lines: readonly L[]): LineGroup<L>[] {
  const out: LineGroup<L>[] = []
  let last: LineGroup<L> | null = null
  for (const l of lines) {
    if (isBundleLine(l)) {
      last = { line: l, parts: [] }
      out.push(last)
    } else if (isPartLine(l)) {
      const named = l.parentLineId ? out.find((g) => isBundleLine(g.line) && g.line.lineId === l.parentLineId) : null
      const parent = named ?? last
      if (parent) parent.parts.push(l)
      else out.push({ line: l, parts: [] })
    } else {
      last = null
      out.push({ line: l, parts: [] })
    }
  }
  return out
}

/** How many whole bundles are handed over: each item handed over for that many (the server's rule, for a tick not yet answered). */
export function bundleHandedOver(bundle: { quantity: number; handedOver: number }, parts: readonly { quantity: number; handedOver: number }[]): number {
  if (parts.length === 0 || bundle.quantity <= 0) return bundle.handedOver
  const each = parts.map((p) => {
    const per = Math.max(1, Math.round(p.quantity / bundle.quantity))
    return Math.floor(Math.min(p.handedOver, p.quantity) / per)
  })
  return Math.max(0, Math.min(bundle.quantity, ...each))
}

/** The lines with each bundle's own count following its items (so a tick on an item shows on its bundle at once). */
export function withBundleCounts<L extends LineLike & { quantity: number; handedOver: number }>(lines: readonly L[]): L[] {
  const groups = groupLines(lines)
  const counts = new Map<string, number>()
  for (const g of groups) if (isBundleLine(g.line)) counts.set(g.line.lineId, bundleHandedOver(g.line, g.parts))
  return lines.map((l) => (counts.has(l.lineId) && counts.get(l.lineId) !== l.handedOver ? { ...l, handedOver: counts.get(l.lineId) as number } : l))
}

/** A bundle's row: "2 of 3 handed over", "All 3 handed over", or null while none of its items is. */
export function partsProgress(parts: readonly { quantity: number; handedOver: number }[]): string | null {
  const total = parts.reduce((s, p) => s + p.quantity, 0)
  const handed = parts.reduce((s, p) => s + Math.min(p.handedOver, p.quantity), 0)
  return handedOverProgress(handed, total)
}

/** Every item of a bundle handed over. */
export const partsDone = (parts: readonly { quantity: number; handedOver: number }[]): boolean =>
  parts.length > 0 && parts.every((p) => p.handedOver >= p.quantity)

/** "in Grade 1 starter kit": said beside a part where its bundle isn't above it (the swap dialog). */
export const inBundleLine = (bundleName: string | null | undefined): string | null => (bundleName ? `in ${bundleName}` : null)

// ─── Totals by item ──────────────────────────────────────────────────

/** "Bundles sold", from an answer that may not have them. */
export const bundlesSold = (t: Pick<ItemTotals, 'bundles'> | null | undefined): BundleTotal[] => (Array.isArray(t?.bundles) ? t.bundles : [])

export const bundlesSoldTotals = (rows: readonly BundleTotal[]): { ordered: number; amountCents: number } =>
  rows.reduce((sum, r) => ({ ordered: sum.ordered + r.ordered, amountCents: sum.amountCents + r.amountCents }), { ordered: 0, amountCents: 0 })

// The School Shop's storefront (slice 2): the cart a family keeps in their
// browser, the fixes a quote offers, checkout's checks, and the words the
// public pages and the order page compute. Pure (apart from the cart store,
// which takes its storage as an argument), so it is tested in node
// (shopCart.test.ts). The server prices every cart again and decides; nothing
// here is trusted by it.

import { formatCents } from './paymentField'
import { linesWithTax } from './paymentTax'
import { countLabel, normalizeOptions, optionWord, pluralWord } from './shop'
import { childrenFor } from './shopLimits'
import { choiceKey, cleanChoices, estimateParts, isBundle, partsChoices } from './shopBundles'
import { STAFF_PRICE_LABEL, discountTotalsOf, isStaffViewer, reasonsFromLines, staffUnitPrice } from './shopDiscounts'
import type {
  BundleChoice,
  PlaceOrder,
  PublicOrder,
  PublicOrderItem,
  PublicProduct,
  PublicShop,
  PublicShopChild,
  PublicShopViewer,
  PublicVariant,
  QuoteLine,
  ShopFulfilment,
  ShopPayMethod,
  ShopQuote,
  TaxMode,
} from '@/services/types/shop'

// ─── The server's limits and words ───────────────────────────────────

/** Different sizes in one order. */
export const CART_MAX_LINES = 20
/** The most of one size any product allows (its maxPerOrder is lower or equal). */
export const CART_MAX_QUANTITY = 99
export const BUYER_NAME_MAX = 120
export const EMAIL_MAX = 254
export const PHONE_MAX = 30
export const STUDENT_NAME_MAX = 120
export const GRADE_MAX = 20
export const NOTE_MAX = 500

export const STUDENT_NAME_PROBLEM = 'Add the student’s name so the school knows who it’s for.'
export const FULFILMENT_PROBLEM = 'Choose how you’d like to get your order.'
export const ORDER_CANCELLED = 'This order was cancelled because it wasn’t paid in time. Nothing was charged.'
export const SHOP_CANT_ORDER = 'The shop can’t take orders right now. Please check back soon.'
export const PREVIEW_NOTICE = 'Preview: your shop is closed. Only staff can see this.'

// ─── The cart ────────────────────────────────────────────────────────

/**
 * One line of the cart: a size (a combination) and how many, and, once a
 * signed-in parent says so, who it is for (slice 6): a child's id, null for
 * "someone else", absent while not chosen. The same combination can be in
 * the cart more than once, for different children. A cart saved before
 * slice 6 is the same list without `studentId`.
 *
 * Slice 7: a bundle's line names the bundle's one variant and carries the
 * combination chosen for each item (`choices`); the same bundle with other
 * choices is another line. A cart saved before slice 7 has no `choices`.
 */
export interface CartItem {
  variantId: string
  quantity: number
  studentId?: string | null
  choices?: BundleChoice[]
}

/** The part of localStorage the cart uses (a fake in tests). */
export interface CartStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** One cart per school: 'sm.shopCart:<slug>'. */
export const cartStorageKey = (schoolSlug: string): string => `sm.shopCart:${schoolSlug.trim().toLowerCase()}`

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

const clampQuantity = (n: number, max = CART_MAX_QUANTITY): number => Math.max(0, Math.min(Math.floor(n), max))

/**
 * A line is a combination for one child, or for no child: "someone else" and
 * "not chosen yet" are the same line to the server. A bundle's line also
 * carries its choices (a line without them keeps its slice 6 key).
 */
export const lineKey = (variantId: string, studentId?: string | null, choices?: readonly BundleChoice[] | null): string => {
  const base = `${variantId}|${studentId ?? ''}`
  return choices && choices.length > 0 ? `${base}|${choiceKey(choices)}` : base
}
export const itemKey = (i: Pick<CartItem, 'variantId' | 'studentId' | 'choices'>): string => lineKey(i.variantId, i.studentId, i.choices)

/**
 * What is being bought, whoever it is for: the combination, or a bundle with
 * its choices. Who each line is for is said per this (checkout's "who it's
 * for" lists each once).
 */
export const sizeKey = (i: Pick<CartItem, 'variantId' | 'choices'>): string =>
  i.choices && i.choices.length > 0 ? `${i.variantId}#${choiceKey(i.choices)}` : i.variantId

/** An item with its child as given: a child's id, null for someone else, or none (not chosen); and a bundle's choices. */
const item = (variantId: string, quantity: number, studentId?: string | null, choices?: readonly BundleChoice[] | null): CartItem => {
  const base: CartItem = studentId === undefined ? { variantId, quantity } : { variantId, quantity, studentId }
  return choices && choices.length > 0 ? { ...base, choices: [...choices] } : base
}

/**
 * Whatever was stored, as a clean cart: valid sizes only, whole quantities
 * from 1 to 99, the same size for the same child once (quantities added), at
 * most 20 lines. A bundle's choices are kept when they can be read (valid
 * ids, one per item). Anything unreadable is an empty cart.
 */
export function normalizeCart(raw: unknown): CartItem[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items) ? (raw as { items: unknown[] }).items : []
  let out: CartItem[] = []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue
    const { variantId, quantity, studentId, choices } = entry as { variantId?: unknown; quantity?: unknown; studentId?: unknown; choices?: unknown }
    if (typeof variantId !== 'string' || !ID_RE.test(variantId)) continue
    const qty = typeof quantity === 'number' && Number.isFinite(quantity) ? clampQuantity(quantity) : 0
    if (qty < 1) continue
    const who = typeof studentId === 'string' && ID_RE.test(studentId) ? studentId : studentId === null ? null : undefined
    out = addItem(out, variantId, qty, CART_MAX_QUANTITY, who, cleanChoices(choices))
  }
  return out
}

/** A stored cart (JSON), or an empty one when it can't be read. */
export function parseCart(text: string | null | undefined): CartItem[] {
  if (!text) return []
  try {
    return normalizeCart(JSON.parse(text))
  } catch {
    return []
  }
}

/** How many of a size the cart has, across every child. */
export const quantityOf = (items: readonly CartItem[], variantId: string): number =>
  items.reduce((sum, i) => (i.variantId === variantId ? sum + i.quantity : sum), 0)

/** How many one line has. */
export const lineQuantity = (items: readonly CartItem[], key: string): number => items.find((i) => itemKey(i) === key)?.quantity ?? 0

/** Every item, counted: "Cart · 3". */
export const cartCount = (items: readonly CartItem[]): number => items.reduce((sum, i) => sum + i.quantity, 0)

/** A new line can't go in: the cart already has 20 lines. */
export const cartIsFull = (items: readonly CartItem[], variantId: string, studentId?: string | null, choices?: readonly BundleChoice[] | null): boolean =>
  items.length >= CART_MAX_LINES && !items.some((i) => itemKey(i) === lineKey(variantId, studentId, choices))

/** Where a new line for a size goes: after the size's other lines, else last. */
const insertLine = (items: readonly CartItem[], line: CartItem): CartItem[] => {
  let at = -1
  items.forEach((i, n) => { if (i.variantId === line.variantId) at = n })
  return at < 0 ? [...items, line] : [...items.slice(0, at + 1), line, ...items.slice(at + 1)]
}

/**
 * Adds to the cart: the same size for the same child adds to its line, never
 * taking the size past `max` across all its lines (the size's maxQuantity when
 * known). A new line goes after the size's others, else last; with 20 lines
 * already, the cart is returned as it was. More of a line marked "someone
 * else" makes it not chosen again, so the family says who the new ones are for.
 * A bundle's `choices` make its line (the bundle's `max` covers all its lines).
 */
export function addItem(items: readonly CartItem[], variantId: string, quantity: number, max = CART_MAX_QUANTITY, studentId?: string | null, choices?: readonly BundleChoice[] | null): CartItem[] {
  const add = clampQuantity(quantity)
  if (add < 1) return [...items]
  const limit = Math.max(1, Math.min(max, CART_MAX_QUANTITY))
  const key = lineKey(variantId, studentId, choices)
  const at = items.findIndex((i) => itemKey(i) === key)
  const others = quantityOf(items, variantId) - (at >= 0 ? items[at].quantity : 0)
  if (at >= 0) {
    const current = items[at].quantity
    const next = Math.min(current + add, Math.max(limit - others, current))
    return items.map((i, n) => (n === at ? item(variantId, next, studentId === undefined && i.studentId === null ? undefined : i.studentId, i.choices) : i))
  }
  if (items.length >= CART_MAX_LINES) return [...items]
  const room = Math.min(add, limit - others)
  if (room < 1) return [...items]
  return insertLine(items, item(variantId, room, studentId, choices))
}

/** Sets one line's quantity (the size for that child, or for no child); 0 or less takes it out. */
export function setItemQuantity(items: readonly CartItem[], variantId: string, quantity: number, studentId?: string | null, choices?: readonly BundleChoice[] | null): CartItem[] {
  return setLineQuantity(items, lineKey(variantId, studentId, choices), quantity)
}

/**
 * A bundle's line chosen again ("Choose again" from the cart): the line
 * takes the new choices and keeps its quantity and child, joining a line
 * that already has those choices.
 */
export function changeChoices(items: readonly CartItem[], key: string, choices: readonly BundleChoice[]): CartItem[] {
  const from = items.find((i) => itemKey(i) === key)
  if (!from) return [...items]
  const target = lineKey(from.variantId, from.studentId, choices)
  if (target === key) return [...items]
  if (items.some((i) => itemKey(i) === target)) {
    return removeCartLine(items, key).map((i) => (itemKey(i) === target ? { ...i, quantity: Math.min(CART_MAX_QUANTITY, i.quantity + from.quantity) } : i))
  }
  return items.map((i) => (itemKey(i) === key ? item(i.variantId, i.quantity, i.studentId, choices) : i))
}

export function setLineQuantity(items: readonly CartItem[], key: string, quantity: number): CartItem[] {
  const qty = clampQuantity(quantity)
  if (qty < 1) return removeCartLine(items, key)
  return items.map((i) => (itemKey(i) === key ? { ...i, quantity: qty } : i))
}

/** Takes a size out of the cart, every child's line of it. */
export const removeItem = (items: readonly CartItem[], variantId: string): CartItem[] =>
  items.filter((i) => i.variantId !== variantId)

/** Takes one line out. */
export const removeCartLine = (items: readonly CartItem[], key: string): CartItem[] => items.filter((i) => itemKey(i) !== key)

/** Two carts as one (another tab's, say): the same size for the same child adds up. */
export function mergeCarts(base: readonly CartItem[], extra: readonly CartItem[]): CartItem[] {
  return extra.reduce<CartItem[]>((cart, i) => addItem(cart, i.variantId, i.quantity, CART_MAX_QUANTITY, i.studentId, i.choices), [...base])
}

/** The same cart always gives the same text: what a quote and an order attempt are for. */
export const cartSignature = (items: readonly CartItem[]): string =>
  items.map((i) => `${i.variantId}${i.studentId ? `@${i.studentId}` : ''}${i.choices?.length ? `#${choiceKey(i.choices)}` : ''}:${i.quantity}`).join('|')

/** The items a quote or an order sends: a child's id only when there is one, a bundle's choices only for a bundle. */
export const quoteItems = (items: readonly CartItem[]): { variantId: string; quantity: number; studentId?: string; choices?: BundleChoice[] }[] =>
  items.map((i) => ({
    variantId: i.variantId,
    quantity: i.quantity,
    ...(typeof i.studentId === 'string' ? { studentId: i.studentId } : {}),
    ...(i.choices && i.choices.length > 0 ? { choices: i.choices.map((c) => ({ itemId: c.itemId, variantId: c.variantId })) } : {}),
  }))

// ─── Who each line is for (slice 6) ──────────────────────────────────

/**
 * The cart as this viewer can send it: a guest names no child (and one
 * child named by someone signed in before is dropped); a parent's lines name
 * only their own children; with one child, everything is for them. Lines
 * that become the same are added up.
 */
export function cartForViewer(items: readonly CartItem[], viewer: Pick<PublicShopViewer, 'signedIn' | 'children'> | null | undefined): CartItem[] {
  if (!viewer) return [...items]
  const kids = viewer.signedIn ? viewer.children : []
  const only = kids.length === 1 ? kids[0].studentId : null
  const mine = new Set(kids.map((k) => k.studentId))
  const mapped = items.map((i) => {
    if (only) return item(i.variantId, i.quantity, only, i.choices)
    if (typeof i.studentId === 'string' && !mine.has(i.studentId)) return item(i.variantId, i.quantity, undefined, i.choices)
    if (!viewer.signedIn || kids.length === 0) return item(i.variantId, i.quantity, undefined, i.choices)
    return i
  })
  // Nothing to change: the very same cart, so a page keyed on it doesn't ask again.
  if (mapped.every((m, n) => m === items[n])) return items as CartItem[]
  return mergeCarts([], mapped)
}

// Below, a "size" is what sizeKey names: a combination, or a bundle with its choices.

/** The variant and choices a size stands for, from one of its lines (or the size itself, for a plain combination). */
const sizeOf = (items: readonly CartItem[], size: string): { variantId: string; choices?: BundleChoice[] } => {
  const line = items.find((i) => sizeKey(i) === size)
  return line ? { variantId: line.variantId, choices: line.choices } : { variantId: size }
}

/** One size's lines, by who they're for: each child's, someone else's (null), and what's still to choose. */
export function childSplit(items: readonly CartItem[], size: string): { total: number; byChild: Record<string, number>; someoneElse: number; unassigned: number } {
  const byChild: Record<string, number> = {}
  let someoneElse = 0
  let unassigned = 0
  for (const i of items) {
    if (sizeKey(i) !== size) continue
    if (typeof i.studentId === 'string') byChild[i.studentId] = (byChild[i.studentId] ?? 0) + i.quantity
    else if (i.studentId === null) someoneElse += i.quantity
    else unassigned += i.quantity
  }
  return { total: someoneElse + unassigned + Object.values(byChild).reduce((a, b) => a + b, 0), byChild, someoneElse, unassigned }
}

/** All of a size for one child (or someone else): its lines become one, where the first was. */
export function assignChild(items: readonly CartItem[], size: string, studentId: string | null): CartItem[] {
  const total = items.reduce((sum, i) => (sizeKey(i) === size ? sum + i.quantity : sum), 0)
  if (total < 1) return [...items]
  const first = items.findIndex((i) => sizeKey(i) === size)
  const out: CartItem[] = []
  items.forEach((i, n) => {
    if (n === first) out.push(item(i.variantId, total, studentId, i.choices))
    else if (sizeKey(i) !== size) out.push(i)
  })
  return out
}

/** "Everything for Noor". */
export function assignEveryone(items: readonly CartItem[], studentId: string): CartItem[] {
  const sizes = [...new Set(items.map(sizeKey))]
  return sizes.reduce<CartItem[]>((cart, s) => assignChild(cart, s, studentId), [...items])
}

/**
 * A child's stepper when a size is split between children ("1 for Noor, 1
 * for Zayd"): more takes from what's still to choose first, then adds (never
 * past `max` for the size); fewer takes that child's away. `studentId` null
 * is the "someone else" line.
 */
export function setChildQuantity(items: readonly CartItem[], size: string, studentId: string | null, quantity: number, max = CART_MAX_QUANTITY): CartItem[] {
  const want = clampQuantity(quantity)
  const split = childSplit(items, size)
  const cap = Math.min(max, CART_MAX_QUANTITY)
  const { variantId, choices } = sizeOf(items, size)
  if (studentId === null) {
    // The size's line for no child, as "someone else".
    const noChild = lineKey(variantId, undefined, choices)
    const current = lineQuantity(items, noChild)
    const next = Math.min(want, current + Math.max(0, cap - split.total))
    if (next < 1) return removeCartLine(items, noChild)
    if (items.some((i) => itemKey(i) === noChild)) return items.map((i) => (itemKey(i) === noChild ? item(variantId, next, null, choices) : i))
    return items.length >= CART_MAX_LINES ? [...items] : insertLine(items, item(variantId, next, null, choices))
  }
  const key = lineKey(variantId, studentId, choices)
  const current = lineQuantity(items, key)
  if (want <= current) return setLineQuantity(items, key, want)
  const fromChoose = Math.min(want - current, split.unassigned)
  const extra = Math.max(0, Math.min(want - current - fromChoose, cap - split.total))
  if (fromChoose + extra === 0) return [...items]
  const out = fromChoose > 0 ? setLineQuantity(items, lineKey(variantId, undefined, choices), split.unassigned - fromChoose) : [...items]
  if (out.some((i) => itemKey(i) === key)) return out.map((i) => (itemKey(i) === key ? { ...i, quantity: i.quantity + fromChoose + extra } : i))
  return out.length >= CART_MAX_LINES ? [...items] : insertLine(out, item(variantId, fromChoose + extra, studentId, choices))
}

/** The sizes (sizeKey) a parent with two or more children still has to say who they're for. */
export const unassignedSizes = (items: readonly CartItem[]): string[] =>
  [...new Set(items.filter((i) => i.studentId === undefined).map(sizeKey))]

/** Moves one line to another child (the fix "For Zayd instead"), adding to that child's line when there is one. */
export function moveLine(items: readonly CartItem[], key: string, studentId: string): CartItem[] {
  const from = items.find((i) => itemKey(i) === key)
  if (!from || from.studentId === studentId) return [...items]
  const target = lineKey(from.variantId, studentId, from.choices)
  if (items.some((i) => itemKey(i) === target)) {
    return removeCartLine(items, key).map((i) => (itemKey(i) === target ? { ...i, quantity: Math.min(CART_MAX_QUANTITY, i.quantity + from.quantity) } : i))
  }
  return items.map((i) => (itemKey(i) === key ? item(i.variantId, i.quantity, studentId, i.choices) : i))
}

// ─── The cart's storage ──────────────────────────────────────────────

/**
 * The browser's localStorage when it works, or null (private browsing, a
 * full disk, storage blocked, or no browser at all).
 */
export function browserStorage(): CartStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const probe = 'sm.shopCart:probe'
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    return window.localStorage
  } catch {
    return null
  }
}

// Where a cart lives when storage refuses it, for as long as the page is open.
const memoryCarts = new Map<string, CartItem[]>()

export interface CartStore {
  /** The cart now; the same array until it changes (for useSyncExternalStore). */
  get(): CartItem[]
  set(items: readonly CartItem[]): void
  clear(): void
  /** Reads storage again (another tab changed it). */
  refresh(): void
  subscribe(listener: () => void): () => void
}

/**
 * One school's cart. It is kept in `storage` when it can be, and in memory
 * when storage is missing or throws, so a family never loses what they
 * picked while the page is open.
 */
export function createCartStore(schoolSlug: string, storage: CartStorage | null): CartStore {
  const key = cartStorageKey(schoolSlug)
  const listeners = new Set<() => void>()
  const read = (): CartItem[] => {
    if (storage) {
      try {
        const text = storage.getItem(key)
        if (text !== null) return parseCart(text)
      } catch {
        // Fall through to the copy in memory.
      }
    }
    return memoryCarts.get(key) ?? []
  }
  let current = read()
  const emit = () => listeners.forEach((l) => l())
  return {
    get: () => current,
    set(items) {
      current = normalizeCart(items)
      memoryCarts.set(key, current)
      if (storage) {
        try {
          if (current.length === 0) storage.removeItem(key)
          else storage.setItem(key, JSON.stringify(current))
        } catch {
          // Kept in memory; storage may work again next time.
        }
      }
      emit()
    },
    clear() {
      this.set([])
    },
    refresh() {
      const next = read()
      if (cartSignature(next) === cartSignature(current)) return
      current = next
      emit()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

// ─── A quote's fixes ─────────────────────────────────────────────────

export type QuoteFix =
  | { kind: 'lower'; quantity: number; label: string }
  | { kind: 'remove'; label: string }
  /** Slice 6: put the line on another child ("For Zayd instead"). */
  | { kind: 'child'; studentId: string; label: string }
  /** Slice 7: go back to the bundle's page and choose its items again. Nothing changes here. */
  | { kind: 'choose'; label: string }

/** A quote line's own key: its size and its child, and for a bundle the choices its parts name. */
export const quoteLineKey = (line: Pick<QuoteLine, 'variantId' | 'studentId' | 'parts'>): string =>
  lineKey(line.variantId, line.studentId, partsChoices(line.parts))

/**
 * The cart line each quote line is for, by key; a line the server answered
 * differently (a bundle's item it filled in itself, say) is the cart's line
 * in the same place, when that is the same size for the same child. The
 * quote lists lines in the cart's order.
 */
export function cartKeysFor(items: readonly CartItem[], lines: readonly Pick<QuoteLine, 'variantId' | 'studentId' | 'parts'>[]): string[] {
  const keys = new Set(items.map(itemKey))
  const used = new Set<string>()
  return lines.map((line, n) => {
    const own = quoteLineKey(line)
    if (keys.has(own) && !used.has(own)) {
      used.add(own)
      return own
    }
    const same = (i: CartItem | undefined) => Boolean(i && i.variantId === line.variantId && (i.studentId ?? null) === (line.studentId ?? null) && !used.has(itemKey(i)))
    const at = same(items[n]) ? items[n] : items.find(same)
    if (!at) return own
    used.add(itemKey(at))
    return itemKey(at)
  })
}

/** The one-tap fix for a line with a problem: lower it to what's left, or take it out. */
export function quoteFix(line: Pick<QuoteLine, 'problem'>): QuoteFix | null {
  const p = line.problem
  if (!p) return null
  if ((p.code === 'LIMITED' || p.code === 'LIMIT_REACHED') && typeof p.availableQuantity === 'number' && p.availableQuantity >= 1) {
    return { kind: 'lower', quantity: p.availableQuantity, label: `Change to ${p.availableQuantity}` }
  }
  return { kind: 'remove', label: 'Remove' }
}

/**
 * Every one-tap fix a line offers, the best first: lower it to what's left;
 * for the wrong grade, or no child said, each child the product is for
 * ("For Zayd instead"); for a per-student limit reached, each other child;
 * and Remove.
 */
export function lineFixes(
  line: Pick<QuoteLine, 'problem' | 'studentId'> & Partial<Pick<QuoteLine, 'kind' | 'parts'>>,
  { children = [], product = null }: { children?: readonly PublicShopChild[]; product?: Pick<PublicProduct, 'grades' | 'limitLine'> | null } = {},
): QuoteFix[] {
  const p = line.problem
  if (!p) return []
  const remove: QuoteFix = { kind: 'remove', label: 'Remove' }
  const main = quoteFix(line)
  // A bundle whose item can't be had as chosen: lower how many bundles, or go back and choose again.
  const bundle = line.kind === 'bundle' || (Array.isArray(line.parts) && line.parts.length > 0)
  if (bundle && (p.code === 'CHOOSE_ITEMS' || p.code === 'SOLD_OUT' || p.code === 'LIMITED')) {
    const choose: QuoteFix = { kind: 'choose', label: p.code === 'CHOOSE_ITEMS' ? 'Choose now' : 'Choose again' }
    if (main && main.kind === 'lower') return [main, choose]
    return [choose, remove]
  }
  if (main && main.kind === 'lower') return [main]
  const others = childrenFor(children, product?.grades).filter((c) => c.studentId !== line.studentId)
  const perStudent = /per student/i.test(product?.limitLine ?? '')
  if (p.code === 'NOT_FOR_GRADE' || p.code === 'CHOOSE_CHILD' || (p.code === 'LIMIT_REACHED' && perStudent)) {
    const instead = p.code !== 'CHOOSE_CHILD' && others.length === 1
    return [...others.map((c): QuoteFix => ({ kind: 'child', studentId: c.studentId, label: instead ? `For ${c.name} instead` : `For ${c.name}` })), remove]
  }
  return [remove]
}

/** A fix applied to the line it is for (its cart key, when the page knows it: see cartKeysFor). */
export function applyFix(items: readonly CartItem[], line: Pick<QuoteLine, 'variantId' | 'studentId'> & Partial<Pick<QuoteLine, 'parts'>>, fix: QuoteFix, key: string = quoteLineKey(line)): CartItem[] {
  if (fix.kind === 'lower') return setLineQuantity(items, key, fix.quantity)
  if (fix.kind === 'child') return moveLine(items, key, fix.studentId)
  if (fix.kind === 'choose') return [...items]
  return removeCartLine(items, key)
}

export function applyQuoteFix(items: readonly CartItem[], line: Pick<QuoteLine, 'variantId' | 'studentId' | 'problem'> & Partial<Pick<QuoteLine, 'parts'>>): CartItem[] {
  const fix = quoteFix(line)
  return fix ? applyFix(items, line, fix) : [...items]
}

/** Every fix at once. */
export const applyQuoteFixes = (items: readonly CartItem[], quote: Pick<ShopQuote, 'lines'>): CartItem[] =>
  quote.lines.reduce<CartItem[]>((cart, line) => applyQuoteFix(cart, line), [...items])

export const quoteProblemCount = (quote: Pick<ShopQuote, 'lines'> | null | undefined): number =>
  (quote?.lines ?? []).filter((l) => l.problem).length

/** Problems whose fix is a tap on the line itself (the product page's limit can't be seen from here). */
export const CHILD_PROBLEMS: readonly string[] = ['NOT_FOR_GRADE', 'LIMIT_REACHED', 'CHOOSE_CHILD']

const totalsOf = (lines: QuoteLine[], taxOf: (line: QuoteLine) => PublicProduct['tax'], taxMode: TaxMode, expected: number): ShopQuote => {
  const counted = lines.filter((l) => !l.problem)
  const taxed = linesWithTax(counted.map((l) => ({ amountCents: l.amountCents, tax: taxOf(l) })), taxMode)
  // Slice 8: what came off the lines (tax is on what is paid); nothing added when nothing did.
  const off = discountTotalsOf(counted)
  return {
    lines,
    subtotalCents: taxed.subtotalCents,
    taxCents: taxed.taxes.reduce((sum, t) => sum + t.cents, 0),
    taxSummary: taxed.taxes,
    totalCents: taxed.totalCents,
    canOrder: lines.length > 0 && lines.length === expected && counted.length === lines.length,
    ...(off ?? {}),
  }
}

/**
 * The cart page's view of a quote: "Say who this is for" waits for
 * checkout (where each line names its child), so those lines count in the
 * totals here and don't stop Checkout.
 */
export function withoutChooseChild(quote: ShopQuote, shop: Pick<PublicShop, 'products' | 'taxMode'> | null): ShopQuote {
  if (!quote.lines.some((l) => l.problem?.code === 'CHOOSE_CHILD')) return quote
  const lines = quote.lines.map((l) => (l.problem?.code === 'CHOOSE_CHILD' ? { ...l, problem: null } : l))
  const taxOf = (l: QuoteLine) => shop?.products.find((p) => p.productId === l.productId)?.tax ?? null
  const shown = totalsOf(lines, taxOf, shop?.taxMode ?? 'added', lines.length)
  // Slice 8: the server's reasons for what it priced, and what came off the lines it left out (their staff prices).
  const waiting = quote.lines.filter((l) => l.problem?.code === 'CHOOSE_CHILD')
  const extra = reasonsFromLines(waiting)
  const reasons = [...(quote.discounts ?? [])]
  for (const r of extra) {
    const at = reasons.findIndex((x) => x.label === r.label)
    if (at >= 0) reasons[at] = { label: r.label, cents: reasons[at].cents + r.cents }
    else reasons.push(r)
  }
  const discounts = quote.discounts ? { discounts: reasons.sort((a, b) => b.cents - a.cents) } : {}
  return { ...shown, ...discounts, ...(quote.code !== undefined ? { code: quote.code } : {}) }
}

/**
 * The cart priced from the shop the page already has, before the server's
 * quote arrives (or after the cart changed and it hasn't answered yet), so
 * quantities and totals follow at once. Sizes the page doesn't know keep the
 * last quote's line. Problems come only from the server.
 */
export function estimateQuote(items: readonly CartItem[], shop: Pick<PublicShop, 'products' | 'taxMode'> & { viewer?: Pick<PublicShopViewer, 'children' | 'staff'> } | null, last: ShopQuote | null = null): ShopQuote {
  const sizes = new Map<string, { product: PublicProduct; variant: PublicVariant }>()
  for (const product of shop?.products ?? []) for (const variant of product.variants) sizes.set(variant.variantId, { product, variant })
  const kids = new Map((shop?.viewer?.children ?? []).map((c) => [c.studentId, c.name]))
  const lastLines = new Map((last?.lines ?? []).map((l) => [quoteLineKey(l), l]))
  const lines: QuoteLine[] = []
  const taxes = new Map<QuoteLine, PublicProduct['tax']>()
  for (const i of items) {
    const known = sizes.get(i.variantId)
    const before = lastLines.get(itemKey(i))
    const studentId = typeof i.studentId === 'string' ? i.studentId : null
    if (known) {
      const { product, variant } = known
      const unit = variant.priceCents
      const keep = before && before.quantity === i.quantity ? before.problem : null
      const bundle = isBundle(product)
      // Slice 8: a staff viewer's staff price is the server's own number for them (never a guess at a code or the sibling percent).
      const staff = isStaffViewer(shop?.viewer) ? staffUnitPrice(variant) : null
      const line: QuoteLine = {
        variantId: i.variantId,
        productId: product.productId,
        name: product.name,
        sizeLabel: !bundle && (product.hasSizes || (product.options?.length ?? 0) > 0) ? variant.label : null,
        thumbUrl: product.images[0]?.thumbUrl ?? product.items?.find((x) => x.thumbUrl)?.thumbUrl ?? null,
        unitPriceCents: unit,
        quantity: i.quantity,
        amountCents: (staff ?? unit) * i.quantity,
        ...(staff !== null ? { listAmountCents: unit * i.quantity, discountCents: (unit - staff) * i.quantity, discountLabel: STAFF_PRICE_LABEL } : {}),
        // What this line may hold beside the size's other lines, as the server says it.
        maxQuantity: Math.max(0, variant.maxQuantity - (quantityOf(items, i.variantId) - i.quantity)),
        problem: keep,
        studentId,
        studentName: studentId ? kids.get(studentId) ?? before?.studentName ?? null : null,
        // A bundle's items, as chosen (their problems come with the server's answer).
        ...(bundle ? { kind: 'bundle' as const, parts: estimateParts(product.items ?? [], i.choices, i.quantity).map((part) => ({ ...part, problem: keep ? before?.parts?.find((b) => b.itemId === part.itemId)?.problem ?? null : null })) } : {}),
      }
      lines.push(line)
      taxes.set(line, product.tax)
    } else if (before) {
      // Its old price: nothing known comes off it (the server says, once it answers).
      const line: QuoteLine = { ...before, quantity: i.quantity, amountCents: before.unitPriceCents * i.quantity }
      if (typeof before.listAmountCents === 'number') Object.assign(line, { listAmountCents: null, discountCents: 0, discountLabel: null })
      lines.push(line)
      taxes.set(line, null)
    }
  }
  // A size the page can't price yet waits for the server.
  return totalsOf(lines, (l) => taxes.get(l) ?? null, shop?.taxMode ?? 'added', items.length)
}

// ─── Words on the shop and product pages ─────────────────────────────

/** "1 item", "3 items". */
export const itemsLabel = (n: number): string => `${n} ${n === 1 ? 'item' : 'items'}`

/** A product card's price: "$24.00", or "From $38.00" when sizes cost different amounts. */
export function fromPriceLabel(range: { minCents: number; maxCents: number } | null | undefined): string {
  if (!range) return ''
  return range.minCents === range.maxCents ? formatCents(range.minCents) : `From ${formatCents(range.minCents)}`
}

/** "plus HST" when tax goes on top, "HST included" when it's in the price, or null for none. */
export function taxNoteLabel(tax: { name: string } | null | undefined, mode: TaxMode): string | null {
  if (!tax) return null
  return mode === 'included' ? `${tax.name} included` : `plus ${tax.name}`
}

/** "Only 2 left", "Sold out", or null for a size in stock. Never a number above 3. */
export function stockNote(v: Pick<PublicVariant, 'stock' | 'left'>): string | null {
  if (v.stock === 'out') return 'Sold out'
  if (v.stock === 'low') return v.left && v.left >= 1 && v.left <= 3 ? `Only ${v.left} left` : 'Only a few left'
  return null
}

/**
 * Under a product's name on its card: "Youth XS to Adult L", "One size",
 * for two or more options what they come in ("6 sizes · 3 colours"), or
 * the office's note.
 */
export function cardSubtitle(p: Pick<PublicProduct, 'hasSizes' | 'variants' | 'availabilityNote' | 'options'>): string {
  if (p.availabilityNote) return p.availabilityNote
  const { options } = normalizeOptions(p)
  if (options.length === 0 || p.variants.length === 0) return 'One size'
  if (options.length >= 2) return options.map((o) => countLabel(o.values.length, optionWord(o.name), pluralWord(optionWord(o.name)))).join(' · ')
  const values = options[0].values
  const first = values[0] ?? p.variants[0].label
  const last = values[values.length - 1] ?? p.variants[p.variants.length - 1].label
  return first === last ? first : `${first} to ${last}`
}

const LONG_DAY = { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' } as const
const SHORT_DAY = { timeZone: 'UTC', month: 'short', day: 'numeric' } as const
const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`)

/** 'YYYY-MM-DD' as "Saturday, December 5", never shifted by time zone. */
export const longDay = (iso: string): string => dayOf(iso).toLocaleDateString('en-CA', LONG_DAY)

/** "Order by Saturday, December 5". */
export const orderByLabel = (orderBy: string): string => `Order by ${longDay(orderBy)}`

export type BadgeTone = 'warn' | 'muted' | 'info'

/**
 * The one thing a product's card says before anyone opens it: "Ordering
 * closed", "Sold out", "Sign in to order", "Only 2 left", "Order by Dec 5",
 * in that order of importance; null when there's nothing to say.
 */
export function productBadge(p: Pick<PublicProduct, 'blocked' | 'hasSizes' | 'variants' | 'orderBy' | 'options'>): { label: string; tone: BadgeTone } | null {
  if (p.blocked === 'closed') return { label: 'Ordering closed', tone: 'muted' }
  if (p.blocked === 'sold_out') return { label: 'Sold out', tone: 'muted' }
  if (p.blocked === 'sign_in') return { label: 'Sign in to order', tone: 'info' }
  // Slice 8: a staff viewer and a product that needs a child.
  if (p.blocked === 'families') return { label: 'For families', tone: 'muted' }
  const low = p.variants.filter((v) => v.stock === 'low')
  if (low.length > 0) {
    const available = p.variants.filter((v) => v.stock !== 'out')
    const { options } = normalizeOptions(p)
    if (options.length === 0 || (low.length === 1 && available.length === 1)) return { label: stockNote(low[0]) ?? 'Only a few left', tone: 'warn' }
    if (low.length === 1) return { label: `${stockNote(low[0])} in ${low[0].label}`, tone: 'warn' }
    const many = options.length === 1 ? pluralWord(optionWord(options[0].name)) : 'choices'
    return { label: `Some ${many} almost gone`, tone: 'warn' }
  }
  if (p.orderBy) return { label: `Order by ${dayOf(p.orderBy).toLocaleDateString('en-CA', SHORT_DAY)}`, tone: 'warn' }
  return null
}

/** The size to start with: the only one that can be ordered, else none (the family picks). */
export function startingVariant(p: Pick<PublicProduct, 'hasSizes' | 'variants' | 'options'>): PublicVariant | null {
  const open = p.variants.filter((v) => v.stock !== 'out')
  if (normalizeOptions(p).options.length === 0) return p.variants[0] ?? null
  return open.length === 1 ? open[0] : null
}

/** A combination on the product page can go in the cart: in stock, and some allowed. */
export const canOrderVariant = (v: Pick<PublicVariant, 'stock' | 'maxQuantity'>): boolean => v.stock !== 'out' && v.maxQuantity > 0
export const isSoldOutVariant = (v: Pick<PublicVariant, 'stock'>): boolean => v.stock === 'out'

/** How many more of this size can go in the cart. */
export const roomFor = (v: Pick<PublicVariant, 'variantId' | 'maxQuantity'>, items: readonly CartItem[]): number =>
  Math.max(0, v.maxQuantity - quantityOf(items, v.variantId))

/** "Polo shirt, navy · Youth M": a cart or order line's name with its size. */
export const lineTitle = (name: string, sizeLabel: string | null | undefined): string => (sizeLabel ? `${name} · ${sizeLabel}` : name)

/** Under a cart line's name: "Youth M / Navy · for Noor · $24.00 each". */
export const cartLineDetail = (line: Pick<QuoteLine, 'sizeLabel' | 'studentName' | 'quantity' | 'unitPriceCents'>): string =>
  [line.sizeLabel, line.studentName ? `for ${line.studentName}` : null, line.quantity > 1 ? `${formatCents(line.unitPriceCents)} each` : null].filter(Boolean).join(' · ')

/** Where "Sign in" goes and comes back from. */
export const signInHref = (returnPath: string): string => `/login?next=${encodeURIComponent(returnPath)}`

/** "/maple-grove/shop", "/maple-grove/shop/<id>", "/maple-grove/shop/cart". */
export const shopHref = (schoolSlug: string, rest = ''): string =>
  `/${encodeURIComponent(schoolSlug)}/shop${rest ? `/${rest.replace(/^\/+/, '')}` : ''}`

export const productHref = (schoolSlug: string, productId: string): string => shopHref(schoolSlug, encodeURIComponent(productId))

// ─── Checkout ────────────────────────────────────────────────────────

export interface CheckoutDraft {
  name: string
  email: string
  phone: string
  /** A guest's student, once for the whole order. */
  studentName: string
  studentGrade: string
  note: string
  fulfilment: ShopFulfilment | ''
  method: ShopPayMethod | ''
}

export type CheckoutField = 'name' | 'email' | 'phone' | 'studentName' | 'studentGrade' | 'note' | 'fulfilment' | 'method' | `child:${string}`

/** What the shop offers, in the order checkout lists it. */
export function fulfilmentChoices(shop: Pick<PublicShop, 'fulfilment'>): ShopFulfilment[] {
  return [...(shop.fulfilment.pickup ? ['pickup' as const] : []), ...(shop.fulfilment.sendHome ? ['send_home' as const] : [])]
}

export function payChoices(shop: Pick<PublicShop, 'paying'>): ShopPayMethod[] {
  return [...(shop.paying.card ? ['card' as const] : []), ...(shop.paying.office ? ['office' as const] : [])]
}

/**
 * A fresh checkout: a signed-in parent's name and email filled in (slice 8:
 * a staff member's too), and the only choice already made. Who each line is
 * for lives on the cart's lines (slice 6), so a quote can check the grades
 * and limits.
 */
export function newCheckoutDraft(shop: Pick<PublicShop, 'viewer' | 'fulfilment' | 'paying'>): CheckoutDraft {
  const ways = fulfilmentChoices(shop)
  const pays = payChoices(shop)
  const known = shop.viewer.signedIn || isStaffViewer(shop.viewer)
  return {
    name: known ? shop.viewer.name ?? '' : '',
    email: known ? shop.viewer.email ?? '' : '',
    phone: '',
    studentName: '',
    studentGrade: '',
    note: '',
    fulfilment: ways.length === 1 ? ways[0] : '',
    method: pays[0] ?? '',
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * What to fix before the order can be placed, beside each field. Mirrors the
 * server's checks; it decides. `childLines` are the sizes a signed-in parent
 * with two or more children hasn't said who they're for yet (unassignedSizes).
 */
export function checkoutProblems(d: CheckoutDraft, { guest, childLines = [] }: { guest: boolean; childLines?: readonly string[] }): Partial<Record<CheckoutField, string>> {
  const p: Partial<Record<CheckoutField, string>> = {}
  const name = d.name.trim()
  if (!name) p.name = 'Add your name.'
  else if (name.length > BUYER_NAME_MAX) p.name = `Keep your name to ${BUYER_NAME_MAX} characters.`
  const email = d.email.trim()
  if (!email) p.email = 'Add your email. Your receipt goes there.'
  else if (email.length > EMAIL_MAX || !EMAIL_RE.test(email)) p.email = 'That doesn’t look like an email address.'
  if (d.phone.trim().length > PHONE_MAX) p.phone = `Keep the phone number to ${PHONE_MAX} characters.`
  if (guest) {
    const student = d.studentName.trim()
    if (!student) p.studentName = STUDENT_NAME_PROBLEM
    else if (student.length > STUDENT_NAME_MAX) p.studentName = `Keep the name to ${STUDENT_NAME_MAX} characters.`
    if (d.studentGrade.trim().length > GRADE_MAX) p.studentGrade = `Keep the grade to ${GRADE_MAX} characters.`
  } else {
    for (const variantId of childLines) p[`child:${variantId}`] = 'Choose who this is for.'
  }
  if (d.note.trim().length > NOTE_MAX) p.note = `Keep the note to ${NOTE_MAX} characters.`
  if (!d.fulfilment) p.fulfilment = FULFILMENT_PROBLEM
  if (!d.method) p.method = 'Choose how you’d like to pay.'
  return p
}

const orNull = (text: string): string | null => text.trim() || null

/** The order to send. Check checkoutProblems first. */
export function placeOrderBody(
  d: CheckoutDraft,
  items: readonly CartItem[],
  { clientKey, guest, expectedTotalCents, ui, code }: { clientKey: string; guest: boolean; expectedTotalCents: number; ui?: 'embedded' | 'hosted'; code?: string },
): PlaceOrder {
  const body: PlaceOrder = {
    clientKey,
    // The same size may be here more than once, for different children (and a bundle, with different choices).
    items: quoteItems(guest ? items.map((i) => item(i.variantId, i.quantity, undefined, i.choices)) : items),
    buyer: { name: d.name.trim(), email: d.email.trim().toLowerCase(), phone: orNull(d.phone) },
    fulfilment: d.fulfilment as ShopFulfilment,
    method: d.method as ShopPayMethod,
    note: orNull(d.note),
    expectedTotalCents,
    website: '',
  }
  if (guest) body.student = { name: d.studentName.trim(), grade: orNull(d.studentGrade) }
  if (body.method === 'card') body.ui = ui ?? 'hosted'
  // Slice 8: only a code the server applied to this very cart (see codeToSend).
  if (code) body.code = code
  return body
}

/** Where a refused order's message belongs (a 400's own sentence), or null to show it above Place order. */
export function checkoutErrorPlace(message: string): CheckoutField | null {
  const m = message.toLowerCase()
  if (m === FULFILMENT_PROBLEM.toLowerCase() || /how you.d like to get|pickup|sent home/.test(m)) return 'fulfilment'
  if (/how you.d like to pay|way of paying/.test(m)) return 'method'
  if (/student/.test(m)) return 'studentName'
  if (/\bgrade\b/.test(m)) return 'studentGrade'
  if (/e-?mail/.test(m)) return 'email'
  if (/phone/.test(m)) return 'phone'
  if (/\bnote\b/.test(m)) return 'note'
  if (/\bname\b/.test(m)) return 'name'
  return null
}

/** "The office holds your order for 7 days." */
export const holdNote = (days: number): string => `The office holds your order for ${days} ${days === 1 ? 'day' : 'days'}.`

/** "Place order and pay $86.00" by card; "Place order" to pay at the office (or while the total is still being worked out: `totalCents` null). */
export const placeOrderLabel = (method: ShopPayMethod | '', totalCents: number | null): string =>
  method === 'card' && typeof totalCents === 'number' && totalCents > 0 ? `Place order and pay ${formatCents(totalCents)}` : 'Place order'

/** A one-time key for one attempt at an order (a UUID). */
export function newClientKey(random: () => number = Math.random): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c?.randomUUID && random === Math.random) return c.randomUUID()
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16))
  hex[12] = '4'
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  const h = hex.join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// ─── The family's order page (/pay/<token>) ──────────────────────────

/**
 * Received → Ready → Picked up (or Sent home): each step done or still to
 * come, and the one the order is at now. An order not yet paid by card, or
 * cancelled, has reached none.
 */
export function orderSteps(order: Pick<PublicOrder, 'status' | 'fulfilment'>): { label: string; done: boolean; current: boolean }[] {
  const last = order.fulfilment === 'send_home' ? 'Sent home' : 'Picked up'
  const reached = order.status === 'handed_over' ? 2 : order.status === 'ready' ? 1 : order.status === 'new' ? 0 : -1
  return ['Received', 'Ready', last].map((label, i) => ({ label, done: i <= reached, current: i === reached }))
}

export type OrderTone = 'good' | 'info' | 'warn' | 'muted'

/** The chip beside "Order #1001". `paid`: the charge is paid or settled. */
export function orderChip(order: Pick<PublicOrder, 'status' | 'method'>, paid: boolean): { label: string; tone: OrderTone } {
  if (order.status === 'cancelled') return { label: 'Cancelled', tone: 'muted' }
  if (paid) return { label: 'Paid', tone: 'good' }
  if (order.status === 'awaiting_payment') return { label: 'Waiting for payment', tone: 'warn' }
  return { label: 'To pay at the office', tone: 'info' }
}

/** A time as "3:45 p.m." (in the viewer's own time zone unless one is given). */
export const clockTime = (iso: string, timeZone?: string): string =>
  new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })

/** "Your items are held until 3:45 p.m." (one full stop, though the time ends in one). */
export function heldUntilLabel(payBy: string, timeZone?: string): string {
  const time = clockTime(payBy, timeZone)
  return `Your items are held until ${time}${time.endsWith('.') ? '' : '.'}`
}

/** "Pay $61.02 at the office by Tuesday, December 8." (the school's day). */
export function payAtOfficeLabel(cents: number, holdUntil: string | null | undefined): string {
  if (!holdUntil) return `Pay ${formatCents(cents)} at the office.`
  const day = new Date(holdUntil).toLocaleDateString('en-CA', { timeZone: 'America/Toronto', weekday: 'long', month: 'long', day: 'numeric' })
  return `Pay ${formatCents(cents)} at the office by ${day}.`
}

/** How the family gets the order, in one line. */
export function getItLabel(order: Pick<PublicOrder, 'fulfilment' | 'studentName'>): string {
  if (order.fulfilment === 'pickup') return 'Pick it up at the office.'
  return order.studentName ? `It will be sent home with ${order.studentName}.` : 'It will be sent home with your child.'
}

/** The same line once it's all been handed over: "Picked up on Nov 27." (slice 3). */
export function gotItLabel(order: Pick<PublicOrder, 'fulfilment' | 'studentName' | 'status' | 'handedOverAt'>): string {
  if (order.status !== 'handed_over') return getItLabel(order)
  const day = order.handedOverAt
    ? ` on ${new Date(order.handedOverAt).toLocaleDateString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric' })}`
    : ''
  return order.fulfilment === 'send_home' ? `Sent home${day}.` : `Picked up${day}.`
}

/** Under an order line's name: "Youth M · for Noor". */
export const orderItemDetail = (item: { sizeLabel: string | null; studentName: string | null }): string =>
  [item.sizeLabel, item.studentName ? `for ${item.studentName}` : null].filter(Boolean).join(' · ')

// ─── The family's order page, once the office has it (slice 3) ───────

/** The cancelled order's sentences, by why it was cancelled. */
export const ORDER_CANCELLED_SENTENCES = {
  unpaid: ORDER_CANCELLED,
  office: 'The school cancelled this order.',
  hold_expired: 'This order was cancelled because it wasn’t paid for at the office in time.',
  refunded: 'This order was refunded and cancelled.',
} as const

/** What a cancelled order's page says, and whether to add that nothing was charged. */
export function cancelledSentence(order: Pick<PublicOrder, 'cancelReason'>): { text: string; nothingCharged: boolean } {
  const reason = order.cancelReason ?? 'unpaid'
  const text = ORDER_CANCELLED_SENTENCES[reason] ?? ORDER_CANCELLED
  // The unpaid sentence says it already; a refund was a charge, given back.
  return { text, nothingCharged: reason === 'office' || reason === 'hold_expired' }
}

const shortDay = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric' })

/** The day each step was reached ("Nov 27"), or null: received, ready, then handed over. */
export function orderStepDays(order: Pick<PublicOrder, 'status' | 'placedAt' | 'readyAt' | 'handedOverAt'>): (string | null)[] {
  const steps = orderSteps({ status: order.status, fulfilment: 'pickup' })
  const at = [order.placedAt, order.readyAt ?? null, order.handedOverAt ?? null]
  return at.map((iso, i) => (iso && steps[i].done ? shortDay(iso) : null))
}

/**
 * How much of a line has been handed over: "2 of 3 handed over", "Handed
 * over Nov 28" (the day the whole order was, when it was), "Handed over", or
 * null while none of it is.
 */
export function itemHandedOverLabel(item: Pick<PublicOrderItem, 'quantity' | 'handedOver'>, order: Pick<PublicOrder, 'handedOverAt'>): string | null {
  const done = item.handedOver ?? 0
  if (done <= 0) return null
  if (done < item.quantity) return `${done} of ${item.quantity} handed over`
  return order.handedOverAt ? `Handed over ${shortDay(order.handedOverAt)}` : 'Handed over'
}

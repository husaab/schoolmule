// A product's options and their combinations (slice 6): the product editor's
// draft (up to three options, each a name and its values; one combination per
// set of values, with its own price, stock and hidden), and choosing a
// combination by its options on the storefront, at the counter and in the
// swap dialog. Pure, so the web and the app share it (shopOptions.test.ts).
// The server checks everything again and decides.
//
// A product with one option called Size is exactly today's sizes: the
// editor's first level shows it as the sizes table, and everything it says
// reads "size". A combination is keyed by its values' keys, not their words,
// so renaming a value keeps every price and stock it has.

import { centsToInput } from './paymentField'
import {
  COMBINATION_JOIN,
  MAX_COMBINATIONS,
  MAX_OPTIONS,
  maxValuesFor,
  ONE_SIZE_LABEL,
  OPTION_NAME_MAX,
  PRICE_PROBLEM,
  STAFF_PRICE_NOT_LOWER,
  STAFF_PRICE_PROBLEM,
  STOCK_TEXT_PROBLEM,
  VALUE_MAX,
  combinationLabel,
  intKey,
  moveItem,
  normalizeOptions,
  optionWord,
  priceFromText,
  priceKey,
  sameSizeName,
  stockFromText,
  variantWords,
} from './shop'
import type { ProductOption, ShopProduct, ShopVariantInput, ShopVariantsInput } from '@/services/types/shop'

// ─── The editor's draft ──────────────────────────────────────────────

export interface ValueDraft {
  key: string
  /** As typed ('' while a new size waits for its name). */
  text: string
}

export interface OptionDraft {
  key: string
  name: string
  values: ValueDraft[]
}

/** One combination: a value of each option that has values. */
export interface ComboDraft {
  /** The variantId, or a made-up key for a new one. */
  key: string
  variantId: string | null
  /** optionKey → valueKey. */
  picks: Record<string, string>
  /** Its own price; empty uses the product's. */
  priceText: string
  /** Empty: not counted. */
  stockText: string
  hidden: boolean
  soldCount: number
  /** Missing from the saved product (never offered): not sent while it stays hidden. */
  absent?: boolean
  /** Slice 8: its own staff price; empty uses the product's (missing reads as empty). */
  staffPriceText?: string
}

/** A saved combination, to give back its id should its values come back before a save. */
interface ComboSeed {
  variantId: string
  priceText: string
  stockText: string
  hidden: boolean
  soldCount: number
  staffPriceText: string
}

/** A saved variant that fits no combination of the options (ordered, then its value went): the server keeps it hidden. */
export interface KeptVariant {
  variantId: string
  label: string
  soldCount: number
}

export interface OptionsDraft {
  hasOptions: boolean
  options: OptionDraft[]
  /** In order: the first option's values outermost. */
  combos: ComboDraft[]
  /** Saved variants that fit no combination. Never sent; shown so nothing vanishes unexplained. */
  kept: KeptVariant[]
  /** The saved combinations by label (lower case). */
  pool: Record<string, ComboSeed>
  /** Put aside by "No options"; choosing "It comes in choices" again before saving brings them back. */
  setAside: { options: OptionDraft[]; combos: ComboDraft[] } | null
}

let seq = 0
const newKey = (prefix: string) => `${prefix}-${++seq}`

const labelKey = (label: string) => label.trim().replace(/\s+/g, ' ').toLowerCase()

/** Two values (or option names) are the same whatever their case and spacing. */
export const sameText = sameSizeName

const valueText = (o: OptionDraft, valueKey: string | undefined): string => o.values.find((v) => v.key === valueKey)?.text ?? ''

/** A combination's values, in the options' order (options without values left out). */
export const comboValues = (d: Pick<OptionsDraft, 'options'>, c: Pick<ComboDraft, 'picks'>): string[] =>
  d.options.filter((o) => o.values.length > 0).map((o) => valueText(o, c.picks[o.key]))

/** "Youth M / Navy". */
export const comboLabel = (d: Pick<OptionsDraft, 'options'>, c: Pick<ComboDraft, 'picks'>): string => combinationLabel(comboValues(d, c))

const seedOf = (v: { variantId: string; priceCents: number | null; stockQty: number | null; hidden: boolean; soldCount: number; staffPriceCents?: number | null }): ComboSeed => ({
  variantId: v.variantId,
  priceText: v.priceCents == null ? '' : centsToInput(v.priceCents),
  stockText: v.stockQty == null ? '' : String(v.stockQty),
  hidden: v.hidden,
  soldCount: v.soldCount,
  staffPriceText: typeof v.staffPriceCents === 'number' ? centsToInput(v.staffPriceCents) : '',
})

const comboFromSeed = (s: ComboSeed, picks: Record<string, string>): ComboDraft => ({
  key: s.variantId,
  variantId: s.variantId,
  picks,
  priceText: s.priceText,
  stockText: s.stockText,
  hidden: s.hidden,
  soldCount: s.soldCount,
  staffPriceText: s.staffPriceText,
})

const blankCombo = (picks: Record<string, string>): ComboDraft => ({
  key: newKey('new'),
  variantId: null,
  picks,
  priceText: '',
  stockText: '',
  hidden: false,
  soldCount: 0,
})

/** Every set of picks, one value of each option that has values, the first option outermost. */
function allPicks(options: readonly OptionDraft[]): Record<string, string>[] {
  const active = options.filter((o) => o.values.length > 0)
  if (active.length === 0) return []
  let out: Record<string, string>[] = [{}]
  for (const o of active) out = out.flatMap((p) => o.values.map((v) => ({ ...p, [o.key]: v.key })))
  return out
}

/** How many combinations the options make (options without values don't count). */
export const combinationCount = (options: readonly Pick<OptionDraft, 'values'>[]): number => {
  const active = options.filter((o) => o.values.length > 0)
  return active.length === 0 ? 0 : active.reduce((n, o) => n * o.values.length, 1)
}

const picksId = (options: readonly OptionDraft[], picks: Record<string, string>) =>
  options.filter((o) => o.values.length > 0).map((o) => picks[o.key]).join('|')

/**
 * The combinations for the options as they are now. A combination keeps its
 * id, price and stock while each of its values is still there; an option
 * that gets its first value gives it to every combination (so adding Colour
 * keeps every size's stock); removing an option keeps the combinations of
 * its first value; a set of values the product had before gets its id back.
 */
function syncCombos(options: readonly OptionDraft[], combos: readonly ComboDraft[], pool: Record<string, ComboSeed>): ComboDraft[] {
  const active = options.filter((o) => o.values.length > 0)
  if (active.length === 0) return []
  const known = new Map(active.map((o) => [o.key, new Set(o.values.map((v) => v.key))]))
  const kept = new Map<string, ComboDraft>()
  for (const c of combos) {
    const picks: Record<string, string> = {}
    let fits = true
    for (const o of active) {
      const k = c.picks[o.key]
      if (k === undefined) picks[o.key] = o.values[0].key
      else if (known.get(o.key)?.has(k)) picks[o.key] = k
      else {
        fits = false
        break
      }
    }
    if (!fits) continue
    const id = picksId(options, picks)
    if (!kept.has(id)) kept.set(id, { ...c, picks })
  }
  const used = new Set([...kept.values()].map((c) => c.variantId).filter(Boolean))
  return allPicks(options).map((picks) => {
    const existing = kept.get(picksId(options, picks))
    if (existing) return existing
    const label = labelKey(active.map((o) => valueText(o, picks[o.key])).join(COMBINATION_JOIN))
    const seed = pool[label]
    if (seed && !used.has(seed.variantId)) {
      used.add(seed.variantId)
      return comboFromSeed(seed, picks)
    }
    return blankCombo(picks)
  })
}

const withOptions = (d: OptionsDraft, options: OptionDraft[]): OptionsDraft => ({ ...d, options, combos: syncCombos(options, d.combos, d.pool) })

/** The product's options and combinations as the editor holds them. */
export function optionsDraftFrom(p: Pick<ShopProduct, 'hasSizes' | 'variants' | 'options'>): OptionsDraft {
  const { options, variants } = normalizeOptions(p)
  const ordered = [...variants].sort((a, b) => a.sortOrder - b.sortOrder)
  const pool: Record<string, ComboSeed> = {}
  for (const v of ordered) pool[labelKey(options.length ? combinationLabel(v.optionValues) : v.label)] = seedOf(v)
  if (options.length === 0) {
    const v = ordered[0]
    return { hasOptions: false, options: [], combos: v ? [comboFromSeed(seedOf(v), {})] : [], kept: [], pool, setAside: null }
  }
  const drafts: OptionDraft[] = options.map((o) => ({ key: newKey('opt'), name: o.name, values: o.values.map((text) => ({ key: newKey('val'), text })) }))
  const used = new Set<string>()
  // A shown variant first: one removed after it was ordered may still carry the same values (its label then says "(removed)").
  const byShown = [...ordered.filter((v) => !v.hidden), ...ordered.filter((v) => v.hidden)]
  const findVariant = (texts: string[]) => {
    const exact = byShown.find((v) => !used.has(v.variantId) && v.optionValues.length === texts.length && v.optionValues.every((x, i) => x === texts[i]))
    return exact ?? byShown.find((v) => !used.has(v.variantId) && v.optionValues.length === texts.length && v.optionValues.every((x, i) => sameText(x, texts[i])))
  }
  const combos = allPicks(drafts).map((picks) => {
    const v = findVariant(drafts.map((o) => valueText(o, picks[o.key])))
    if (!v) return { ...blankCombo(picks), hidden: true, absent: true }
    used.add(v.variantId)
    return comboFromSeed(seedOf(v), picks)
  })
  const kept = ordered.filter((v) => !used.has(v.variantId)).map((v) => ({ variantId: v.variantId, label: v.label, soldCount: v.soldCount }))
  return { hasOptions: true, options: drafts, combos, kept, pool, setAside: null }
}

/** The saved variants kept hidden because they fit no combination (none once their values are back). */
export const keptVariants = (d: OptionsDraft): KeptVariant[] =>
  d.kept.filter((k) => !d.combos.some((c) => c.variantId === k.variantId))

// ─── Switching between no options and choices ────────────────────────

/** "It comes in choices": one option, Size, whose one size waits for a name; choices put aside come back. */
export function switchToChoices(d: OptionsDraft): OptionsDraft {
  if (d.hasOptions) return d
  if (d.setAside && d.setAside.options.length > 0) {
    const one = d.combos[0]
    const combos = d.setAside.combos.map((c) => (one && c.key === one.key ? { ...c, stockText: one.stockText } : c))
    return { ...d, hasOptions: true, options: d.setAside.options, combos, setAside: null }
  }
  const value: ValueDraft = { key: newKey('val'), text: '' }
  const option: OptionDraft = { key: newKey('opt'), name: 'Size', values: [value] }
  const one = d.combos[0]
  const combos = one ? [{ ...one, picks: { [option.key]: value.key } }] : syncCombos([option], [], d.pool)
  return { ...d, hasOptions: true, options: [option], combos, setAside: null }
}

/** "No options": the first combination stays (the product's price, shown); the rest go when saved. */
export function switchToNoOptions(d: OptionsDraft): OptionsDraft {
  if (!d.hasOptions) return d
  const first = d.combos[0] ?? blankCombo({})
  return {
    ...d,
    hasOptions: false,
    combos: [{ ...first, picks: {}, priceText: '', staffPriceText: '', hidden: false }],
    setAside: d.options.length > 0 ? { options: d.options, combos: d.combos } : null,
  }
}

/** How many combinations "No options" will remove when saved (beyond the one kept). */
export const setAsideCount = (d: OptionsDraft): number => Math.max(0, (d.setAside?.combos.length ?? 0) - 1)

// ─── Options ─────────────────────────────────────────────────────────

/** "Add another option" (up to 3), or "Add colour" with a name; it has no values yet. */
export function addOption(d: OptionsDraft, name = ''): OptionsDraft {
  const base = switchToChoices(d)
  if (base.options.length >= MAX_OPTIONS) return base
  return withOptions(base, [...base.options, { key: newKey('opt'), name, values: [] }])
}

export const renameOption = (d: OptionsDraft, optionKey: string, name: string): OptionsDraft =>
  ({ ...d, options: d.options.map((o) => (o.key === optionKey ? { ...o, name } : o)) })

export function moveOption(d: OptionsDraft, optionKey: string, delta: -1 | 1): OptionsDraft {
  return withOptions(d, moveItem(d.options, d.options.findIndex((o) => o.key === optionKey), delta))
}

/** Why an option can't be removed, or null: removing it would drop combinations that have been ordered. */
export function optionRemoveBlock(d: OptionsDraft, optionKey: string): string | null {
  const option = d.options.find((o) => o.key === optionKey)
  if (!option) return null
  if (d.options.length <= 1) return 'A product with choices needs at least one option.'
  const first = option.values[0]?.key
  // Each set of the other values keeps the combination of this option's first value.
  const dropped = d.combos.filter((c) => c.picks[optionKey] !== undefined && c.picks[optionKey] !== first)
  return dropped.some((c) => c.soldCount > 0) ? `More than one ${optionWord(option.name || 'choice')} has been ordered, so it can’t be removed. Hide the ones you no longer sell.` : null
}

export function removeOption(d: OptionsDraft, optionKey: string): OptionsDraft {
  if (optionRemoveBlock(d, optionKey)) return d
  return withOptions(d, d.options.filter((o) => o.key !== optionKey))
}

// ─── Values ──────────────────────────────────────────────────────────

export interface AddResult {
  draft: OptionsDraft
  /** Why some or all of what was typed wasn't added, or null. */
  refused: string | null
}

/** "A product can have up to 200 combinations. This would make 240." */
export const tooManyCombinations = (n: number): string => `A product can have up to ${MAX_COMBINATIONS} combinations. This would make ${n}.`

/**
 * Adds values to an option (typed and Enter, pasted with commas, a preset or
 * a colour), skipping ones already there whatever their case, filling values
 * still waiting for a name first, never past 20 values or 200 combinations.
 * New combinations have no own price and aren't counted.
 */
export function addValues(d: OptionsDraft, optionKey: string, texts: readonly string[]): AddResult {
  const option = d.options.find((o) => o.key === optionKey)
  if (!option) return { draft: d, refused: null }
  const wanted: string[] = []
  let refused: string | null = null
  for (const raw of texts) {
    const t = raw.trim().replace(/\s+/g, ' ')
    if (!t) continue
    if (option.values.some((v) => sameText(v.text, t)) || wanted.some((w) => sameText(w, t))) {
      refused = refused ?? `${t} is already there.`
      continue
    }
    wanted.push(t)
  }
  let values = [...option.values]
  let changed = false
  for (const t of wanted) {
    const blank = values.findIndex((v) => v.text.trim() === '')
    if (blank >= 0) {
      values[blank] = { ...values[blank], text: t }
      changed = true
      continue
    }
    const most = maxValuesFor(d.options.length)
    if (values.length >= most) {
      refused = `${option.name.trim() || 'An option'} can have up to ${most} choices.`
      break
    }
    const next = [...values, { key: newKey('val'), text: t }]
    const count = combinationCount(d.options.map((o) => (o.key === optionKey ? { values: next } : o)))
    if (count > MAX_COMBINATIONS) {
      refused = tooManyCombinations(count)
      break
    }
    values = next
    changed = true
  }
  if (!changed) return { draft: d, refused }
  return { draft: withOptions(d, d.options.map((o) => (o.key === optionKey ? { ...o, values } : o))), refused }
}

/** The editor's first level: "Add a size", a new value waiting for its name (not past 20 or 200). */
export function addBlankValue(d: OptionsDraft, optionKey?: string): OptionsDraft {
  const base = switchToChoices(d)
  // Switching from no options already left a size waiting for its name.
  if (base !== d && base.options[0]?.values.some((v) => v.text.trim() === '')) return base
  const option = base.options.find((o) => o.key === optionKey) ?? base.options[0]
  if (!option || option.values.length >= maxValuesFor(base.options.length)) return base
  const next = [...option.values, { key: newKey('val'), text: '' }]
  if (combinationCount(base.options.map((o) => (o.key === option.key ? { values: next } : o))) > MAX_COMBINATIONS) return base
  return withOptions(base, base.options.map((o) => (o.key === option.key ? { ...o, values: next } : o)))
}

/** Renames a value everywhere on the product: its combinations keep their prices and stock. */
export const renameValue = (d: OptionsDraft, optionKey: string, valueKey: string, text: string): OptionsDraft => ({
  ...d,
  options: d.options.map((o) => (o.key === optionKey ? { ...o, values: o.values.map((v) => (v.key === valueKey ? { ...v, text } : v)) } : o)),
})

export function moveValue(d: OptionsDraft, optionKey: string, valueKey: string, delta: -1 | 1): OptionsDraft {
  return withOptions(d, d.options.map((o) => (o.key === optionKey ? { ...o, values: moveItem(o.values, o.values.findIndex((v) => v.key === valueKey), delta) } : o)))
}

/** Moves a value to another place (dragging a chip). */
export function placeValue(d: OptionsDraft, optionKey: string, valueKey: string, to: number): OptionsDraft {
  return withOptions(d, d.options.map((o) => {
    if (o.key !== optionKey) return o
    const from = o.values.findIndex((v) => v.key === valueKey)
    if (from < 0) return o
    const values = [...o.values]
    const [moved] = values.splice(from, 1)
    values.splice(Math.max(0, Math.min(to, values.length)), 0, moved)
    return { ...o, values }
  }))
}

/** Why a value can't be removed, or null. One whose combinations have been ordered can only be hidden. */
export function valueRemoveBlock(d: OptionsDraft, optionKey: string, valueKey: string): string | null {
  const option = d.options.find((o) => o.key === optionKey)
  if (!option) return null
  if (d.options.length === 1 && option.values.length <= 1) return `A product needs at least one ${optionWord(option.name || 'size')}.`
  if (d.combos.some((c) => c.picks[optionKey] === valueKey && c.soldCount > 0)) return 'It has been ordered, so hide it instead.'
  return null
}

export function removeValue(d: OptionsDraft, optionKey: string, valueKey: string): OptionsDraft {
  if (valueRemoveBlock(d, optionKey, valueKey)) return d
  return withOptions(d, d.options.map((o) => (o.key === optionKey ? { ...o, values: o.values.filter((v) => v.key !== valueKey) } : o)))
}

/** Whether every value of a preset is in the option already. */
export const presetAdded = (d: OptionsDraft, optionKey: string | null, values: readonly string[]): boolean => {
  const option = optionKey ? d.options.find((o) => o.key === optionKey) : d.options[0]
  return Boolean(d.hasOptions && option && values.every((s) => option.values.some((v) => sameText(v.text, s))))
}

/** A preset (or a colour) in one tap; from no options it switches to choices first, filling the size waiting for a name. */
export function addPreset(d: OptionsDraft, optionKey: string | null, values: readonly string[]): AddResult {
  const base = switchToChoices(d)
  const option = (optionKey && base.options.find((o) => o.key === optionKey)) || base.options[0]
  if (!option) return { draft: base, refused: null }
  return addValues(base, option.key, values.filter((s) => !option.values.some((v) => sameText(v.text, s))))
}

// ─── Combinations ────────────────────────────────────────────────────

export type ComboPatch = Partial<Pick<ComboDraft, 'priceText' | 'stockText' | 'hidden' | 'staffPriceText'>>

export const updateCombo = (d: OptionsDraft, comboKey: string, patch: ComboPatch): OptionsDraft => ({
  ...d,
  combos: d.combos.map((c) => (c.key === comboKey ? { ...c, ...patch } : c)),
})

/** "Set every price", "Set every stock", "Hide these": the same change on each of these combinations. */
export const updateCombos = (d: OptionsDraft, comboKeys: readonly string[], patch: ComboPatch): OptionsDraft => {
  const keys = new Set(comboKeys)
  return { ...d, combos: d.combos.map((c) => (keys.has(c.key) ? { ...c, ...patch } : c)) }
}

/** The grid's filter: one option's value ("Navy"). */
export interface ComboFilter {
  optionKey: string
  valueKey: string
}

export const filterCombos = (d: OptionsDraft, filter: ComboFilter | null): ComboDraft[] =>
  filter ? d.combos.filter((c) => c.picks[filter.optionKey] === filter.valueKey) : d.combos

/** Rows above which the grid offers a filter by one option's value. */
export const FILTER_FROM = 10

/** The grid's groups: the combinations of each of the first option's values, in order. */
export function comboGroups(d: OptionsDraft, combos: readonly ComboDraft[]): { valueKey: string; title: string; combos: ComboDraft[] }[] {
  const first = d.options.find((o) => o.values.length > 0)
  if (!first) return []
  return first.values
    .map((v) => ({ valueKey: v.key, title: v.text.trim(), combos: combos.filter((c) => c.picks[first.key] === v.key) }))
    .filter((g) => g.combos.length > 0)
}

// ─── Checks, the body sent, and whether it changed ───────────────────

export interface OptionsProblems {
  /** Beside each option's name, by option key. */
  options: Record<string, string>
  /** About each option's choices (none, or too many), by option key. */
  choices: Record<string, string>
  /** Beside each value, by value key. */
  values: Record<string, string>
  /** Beside each combination, by combo key (slice 8: and its own staff price). */
  combos: Record<string, { price?: string; stock?: string; staff?: string }>
  /** About the whole. */
  general: string | null
  /** The first problem anywhere, for a summary. */
  first: string | null
}

/**
 * What to fix before the options can be saved, in the server's words where
 * it has them. Mirrors the server; it decides. `productPriceText` (slice 8):
 * the product's price as typed, which a combination without its own price
 * uses, so its own staff price must be lower than that.
 */
export function optionsProblems(d: OptionsDraft, productPriceText?: string): OptionsProblems {
  const options: OptionsProblems['options'] = {}
  const choices: OptionsProblems['choices'] = {}
  const values: OptionsProblems['values'] = {}
  const combos: OptionsProblems['combos'] = {}
  let general: string | null = null
  const putCombo = (key: string, field: 'price' | 'stock' | 'staff', message: string) => {
    combos[key] = { ...combos[key], [field]: combos[key]?.[field] ?? message }
  }
  if (d.hasOptions) {
    if (d.options.length === 0 || d.options.every((o) => o.values.length === 0)) general = 'Add at least one size.'
    else if (d.options.length > MAX_OPTIONS) general = `A product can have up to ${MAX_OPTIONS} options.`
    else {
      const count = combinationCount(d.options)
      if (count > MAX_COMBINATIONS) general = tooManyCombinations(count)
    }
    d.options.forEach((o, i) => {
      const name = o.name.trim()
      const word = optionWord(name || 'choice')
      const most = maxValuesFor(d.options.length)
      if (!name) options[o.key] = 'Every option needs a name.'
      else if (name.length > OPTION_NAME_MAX) options[o.key] = `Keep each option’s name to ${OPTION_NAME_MAX} characters.`
      else if (d.options.slice(0, i).some((x) => sameText(x.name, name))) options[o.key] = `You have two options called ${name}.`
      if (o.values.length === 0) choices[o.key] = `Give ${name || 'this option'} at least one choice.`
      else if (o.values.length > most) choices[o.key] = `${name || 'This option'} can have up to ${most} choices.`
      o.values.forEach((v, j) => {
        const t = v.text.trim()
        if (!t) values[v.key] = `Give this ${word} a name.`
        else if (t.length > VALUE_MAX) values[v.key] = `Keep ${word} names to ${VALUE_MAX} characters.`
        else if (o.values.slice(0, j).some((x) => sameText(x.text, t))) values[v.key] = `${name || 'This option'} has ${t} twice.`
      })
    })
    for (const c of d.combos) if (priceFromText(c.priceText) === undefined) putCombo(c.key, 'price', PRICE_PROBLEM)
    // Slice 8: an own staff price is a price, lower than the combination's own price (the product's is checked by the editor).
    for (const c of d.combos) {
      const staff = priceFromText(c.staffPriceText ?? '')
      const own = priceFromText(c.priceText)
      const price = typeof own === 'number' ? own : own === null && productPriceText !== undefined ? priceFromText(productPriceText) : undefined
      if (staff === undefined) putCombo(c.key, 'staff', STAFF_PRICE_PROBLEM)
      else if (staff !== null && typeof price === 'number' && staff >= price) putCombo(c.key, 'staff', STAFF_PRICE_NOT_LOWER)
    }
  }
  for (const c of d.combos) if (stockFromText(c.stockText) === undefined) putCombo(c.key, 'stock', STOCK_TEXT_PROBLEM)
  const firstOption = d.options.map((o) => options[o.key] ?? choices[o.key]).find(Boolean)
  const firstValue = d.options.flatMap((o) => o.values.map((v) => values[v.key])).find(Boolean)
  const firstCombo = d.combos.map((c) => combos[c.key]).find(Boolean)
  const first = general ?? firstOption ?? firstValue ?? (firstCombo ? firstCombo.price ?? firstCombo.stock ?? firstCombo.staff ?? null : null)
  return { options, choices, values, combos, general, first }
}

/** The combinations sent: all but one never offered that stays hidden. */
const sentCombos = (d: OptionsDraft): ComboDraft[] => d.combos.filter((c) => !(c.absent && c.hidden && !c.variantId))

/**
 * Slice 8: a combination's own staff price, sent once any staff price is in
 * play (one typed here, or one the product's variants had when it loaded),
 * so a product that never had one sends what it always did.
 */
const usesStaffPrices = (d: OptionsDraft): boolean =>
  d.combos.some((c) => (c.staffPriceText ?? '').trim() !== '') || Object.values(d.pool).some((s) => s.staffPriceText !== '')

const staffOf = (d: OptionsDraft, c: ComboDraft | null): Pick<ShopVariantInput, 'staffPriceCents'> =>
  usesStaffPrices(d) ? { staffPriceCents: c ? priceFromText(c.staffPriceText ?? '') ?? null : null } : {}

/** The body of PUT …/variants. Check optionsProblems first. */
export function optionsPayload(d: OptionsDraft): ShopVariantsInput {
  const withId = (c: ComboDraft): Pick<ShopVariantInput, 'variantId'> => (c.variantId ? { variantId: c.variantId } : {})
  if (!d.hasOptions) {
    const c = d.combos[0]
    // Without options the product's own staff price is the one: the variant has none of its own.
    return { options: [], variants: c ? [{ ...withId(c), optionValues: [], priceCents: null, stockQty: stockFromText(c.stockText) ?? null, hidden: false, ...staffOf(d, null) }] : [] }
  }
  const options: ProductOption[] = d.options.map((o) => ({ name: o.name.trim(), values: o.values.map((v) => v.text.trim()) }))
  return {
    options,
    variants: sentCombos(d).map((c) => ({
      ...withId(c),
      optionValues: d.options.map((o) => valueText(o, c.picks[o.key]).trim()),
      priceCents: priceFromText(c.priceText) ?? null,
      stockQty: stockFromText(c.stockText) ?? null,
      hidden: c.hidden,
      ...staffOf(d, c),
    })),
  }
}

const optionsKey = (d: OptionsDraft): string =>
  JSON.stringify([
    d.hasOptions,
    d.hasOptions ? d.options.map((o) => [o.name.trim(), o.values.map((v) => v.text.trim())]) : [],
    sentCombos(d).map((c) => [
      c.variantId,
      d.hasOptions ? d.options.map((o) => valueText(o, c.picks[o.key]).trim()) : [ONE_SIZE_LABEL],
      d.hasOptions ? priceKey(c.priceText) : '',
      intKey(c.stockText),
      d.hasOptions && c.hidden,
      d.hasOptions ? priceKey(c.staffPriceText ?? '') : '',
    ]),
  ])

/** Whether the options or combinations differ from what's saved ("24" and "24.00" are the same price). */
export const optionsDirty = (d: OptionsDraft, p: Pick<ShopProduct, 'hasSizes' | 'variants' | 'options'>): boolean =>
  optionsKey(d) !== optionsKey(optionsDraftFrom(p))

/** The editor's words for what it lists: "size"/"sizes" for one option, "combination"/"combinations" for more. */
export const draftWords = (d: Pick<OptionsDraft, 'options'>): { one: string; many: string } =>
  variantWords(d.options.map((o) => ({ name: o.name || 'Size', values: [] })))

/** Which one-tap fills an option offers: the size presets for Size, common colours for Colour. */
export function optionKind(name: string): 'size' | 'colour' | null {
  if (/\bsizes?\b/i.test(name)) return 'size'
  if (/\bcolou?rs?\b/i.test(name)) return 'colour'
  return null
}

// ─── Choosing a combination by its options ───────────────────────────

/** A choice per option, aligned with the options; null for not chosen yet. */
export type Choices = (string | null)[]

export interface WithValues {
  optionValues: readonly string[]
}

/** Whether a combination's values match every choice made (skipping one option, to ask about it). */
export const matchesChoices = (values: readonly string[], choices: Choices, skip = -1): boolean =>
  choices.every((c, i) => i === skip || c === null || values[i] === c)

/** The combination chosen, once every option has a choice. */
export function chosenVariant<V extends WithValues>(variants: readonly V[], choices: Choices): V | null {
  if (choices.length === 0 || choices.some((c) => c === null)) return null
  return variants.find((v) => matchesChoices(v.optionValues, choices)) ?? null
}

/** The combinations still possible with the choices made. */
export const compatibleVariants = <V extends WithValues>(variants: readonly V[], choices: Choices): V[] =>
  variants.filter((v) => matchesChoices(v.optionValues, choices))

export interface ChoiceState {
  /** It can be ordered with the other choices as they are. */
  open: boolean
  /** It can be ordered with some other choices (a tap clears the ones in the way). */
  reachable: boolean
  /** Sold out is why it can't be ordered here. */
  soldOut: boolean
}

/**
 * What one value of one option leads to, given the other choices: a choice
 * that leads to no combination that can be ordered is greyed, "Sold out"
 * when that is why.
 */
export function choiceState<V extends WithValues>(
  variants: readonly V[],
  choices: Choices,
  index: number,
  value: string,
  canOrder: (v: V) => boolean,
  isSoldOut: (v: V) => boolean,
): ChoiceState {
  const withValue = variants.filter((v) => v.optionValues[index] === value)
  const here = withValue.filter((v) => matchesChoices(v.optionValues, choices, index))
  const reachable = withValue.some(canOrder)
  const open = here.some(canOrder)
  const soldOut = !open && (here.length > 0 ? here.every(isSoldOut) : !reachable && withValue.length > 0 && withValue.every(isSoldOut))
  return { open, reachable, soldOut }
}

/**
 * Choosing a value: it is chosen, and any other choice it can't be ordered
 * with is cleared (the later ones first given up), so a tap never leads
 * nowhere.
 */
export function pickChoice<V extends WithValues>(variants: readonly V[], choices: Choices, index: number, value: string, canOrder: (v: V) => boolean): Choices {
  const next = choices.map((c, i) => (i === index ? value : c))
  if (variants.some((v) => canOrder(v) && matchesChoices(v.optionValues, next))) return next
  const kept: Choices = choices.map((_, i) => (i === index ? value : null))
  choices.forEach((c, i) => {
    if (i === index || c === null) return
    const trial = kept.map((k, j) => (j === i ? c : k))
    if (variants.some((v) => canOrder(v) && matchesChoices(v.optionValues, trial))) kept[i] = c
  })
  return kept
}

/**
 * Where a product page starts: on the only combination that can be ordered,
 * else with each option that has only one value that can be ordered chosen
 * (the family picks the rest).
 */
export function startingChoices<V extends WithValues>(options: readonly ProductOption[], variants: readonly V[], canOrder: (v: V) => boolean): Choices {
  const open = variants.filter(canOrder)
  if (open.length === 1) return options.map((_, i) => open[0].optionValues[i] ?? null)
  let choices: Choices = options.map(() => null)
  options.forEach((o, i) => {
    const reachable = o.values.filter((value) => open.some((v) => v.optionValues[i] === value))
    if (reachable.length === 1) choices = pickChoice(variants, choices, i, reachable[0], canOrder)
  })
  return choices
}

/** The first option still to choose, or -1. */
export const firstUnchosen = (choices: Choices): number => choices.findIndex((c) => c === null)

/** The photo tied to a value (the first, in the photos' order), or -1. */
export const photoForValue = (images: readonly { optionIndex?: number | null; optionValue?: string | null }[], index: number, value: string): number =>
  images.findIndex((img) => img.optionIndex === index && img.optionValue != null && img.optionValue === value)

/** The value a photo shows, when it names one the options have ("Navy"), else null. */
export function photoTie(image: { optionIndex?: number | null; optionValue?: string | null }, options: readonly ProductOption[]): { index: number; value: string } | null {
  const i = image.optionIndex
  const v = image.optionValue
  if (typeof i !== 'number' || typeof v !== 'string' || !options[i]?.values.includes(v)) return null
  return { index: i, value: v }
}

/**
 * Whether "This shows…" is offered: when the product has an option that
 * isn't its size (a photo of the navy one helps; a photo of Youth M
 * doesn't), so a product with sizes alone looks as it always did.
 */
export const photoTieOffered = (options: readonly ProductOption[]): boolean =>
  options.some((o) => o.values.length > 0 && optionKind(o.name) !== 'size')

/** The "This shows…" picker's choices, by option, and how each is sent. */
export function photoTieChoices(options: readonly ProductOption[]): { option: string; index: number; values: string[] }[] {
  return options.map((o, index) => ({ option: o.name, index, values: o.values })).filter((g) => g.values.length > 0)
}

/** A value as one string for a native select ("1:Navy"), and back. */
export const tieValue = (index: number, value: string): string => `${index}:${value}`
export function readTieValue(text: string): { optionIndex: number | null; optionValue: string | null } {
  const m = /^(\d+):([\s\S]+)$/.exec(text)
  return m ? { optionIndex: Number(m[1]), optionValue: m[2] } : { optionIndex: null, optionValue: null }
}

// ─── Colours ─────────────────────────────────────────────────────────

const SWATCHES: Record<string, string> = {
  navy: '#1e3a5f',
  black: '#111827',
  white: '#ffffff',
  grey: '#9ca3af',
  gray: '#9ca3af',
  red: '#dc2626',
  'royal blue': '#1d4ed8',
  blue: '#2563eb',
  'light blue': '#7dd3fc',
  green: '#15803d',
  'forest green': '#14532d',
  maroon: '#7f1d1d',
  burgundy: '#7f1d1d',
  gold: '#d4a017',
  yellow: '#facc15',
  orange: '#f97316',
  purple: '#7e22ce',
  pink: '#ec4899',
  teal: '#0d9488',
  brown: '#78350f',
  khaki: '#c3b091',
  beige: '#e7d7b8',
}

/** A dot's colour for a colour's name ("Navy" → #1e3a5f), or null for one it doesn't know. */
export const colourSwatch = (value: string): string | null => SWATCHES[value.trim().replace(/\s+/g, ' ').toLowerCase()] ?? null

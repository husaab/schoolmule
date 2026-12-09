import { describe, expect, it } from 'vitest'
import type { ShopProduct, ShopVariant } from '@/services/types/shop'
import { PRICE_PROBLEM, SIZE_PRESETS } from './shop'
import {
  addBlankValue,
  addOption,
  addPreset,
  addValues,
  choiceState,
  chosenVariant,
  colourSwatch,
  comboGroups,
  comboLabel,
  combinationCount,
  compatibleVariants,
  draftWords,
  filterCombos,
  firstUnchosen,
  keptVariants,
  moveOption,
  moveValue,
  optionKind,
  optionRemoveBlock,
  optionsDirty,
  optionsDraftFrom,
  optionsPayload,
  optionsProblems,
  photoForValue,
  photoTie,
  photoTieChoices,
  photoTieOffered,
  pickChoice,
  placeValue,
  presetAdded,
  readTieValue,
  removeOption,
  removeValue,
  renameOption,
  renameValue,
  setAsideCount,
  startingChoices,
  switchToChoices,
  switchToNoOptions,
  tieValue,
  tooManyCombinations,
  updateCombo,
  updateCombos,
  valueRemoveBlock,
  type OptionsDraft,
} from './shopOptions'

// ─── Fixtures ────────────────────────────────────────────────────────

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

type P = Pick<ShopProduct, 'hasSizes' | 'variants' | 'options'>

const oneSize = (over: Partial<ShopVariant> = {}): P => ({ hasSizes: false, variants: [variant({ variantId: 'v1', ...over })] })

/** A product from before slice 6: sizes only, no `options`. */
const sized = (labels: string[], over: Partial<ShopVariant>[] = []): P => ({
  hasSizes: true,
  variants: labels.map((label, i) => variant({ variantId: `v${i}`, label, sortOrder: i, ...over[i] })),
})

/** Size × Colour, every combination, ids "S/Navy". */
const polo = (over: Record<string, Partial<ShopVariant>> = {}): P => {
  const sizes = ['S', 'M', 'L']
  const colours = ['Navy', 'White']
  const variants: ShopVariant[] = []
  sizes.forEach((s) => colours.forEach((c) => {
    const id = `${s}/${c}`
    variants.push(variant({ variantId: id, label: `${s} / ${c}`, optionValues: [s, c], sortOrder: variants.length, ...over[id] }))
  }))
  return { hasSizes: true, options: [{ name: 'Size', values: sizes }, { name: 'Colour', values: colours }], variants }
}

const values = (d: OptionsDraft, i = 0) => d.options[i].values.map((v) => v.text)
const labels = (d: OptionsDraft) => d.combos.map((c) => comboLabel(d, c))
const keyOf = (d: OptionsDraft, text: string, i = 0) => d.options[i].values.find((v) => v.text === text)!.key
const comboOf = (d: OptionsDraft, label: string) => d.combos.find((c) => comboLabel(d, c) === label)!

// ─── One option: today's sizes ───────────────────────────────────────

describe('one option, as sizes were', () => {
  it('has the three presets from the mockup', () => {
    expect(SIZE_PRESETS.map((p) => p.label)).toEqual(['Youth XS–XL', 'Adult S–XXL', 'Sizes 4–16'])
  })

  it('reads an older answer into one option "Size", in order, with text as the boxes show it', () => {
    const d = optionsDraftFrom(sized(['Youth M', 'Youth S'], [{ sortOrder: 2, priceCents: 2000, stockQty: 15 }, { sortOrder: 1 }]))
    expect(d.options.map((o) => o.name)).toEqual(['Size'])
    expect(values(d)).toEqual(['Youth S', 'Youth M'])
    expect(comboOf(d, 'Youth M')).toMatchObject({ variantId: 'v0', priceText: '20.00', stockText: '15' })
    expect(comboOf(d, 'Youth S')).toMatchObject({ priceText: '', stockText: '' })
  })

  it('switching to choices leaves the one size waiting for a name, and a preset fills it first', () => {
    const one = optionsDraftFrom(oneSize({ stockQty: 4 }))
    const s = switchToChoices(one)
    expect(s.hasOptions).toBe(true)
    expect(s.options[0].name).toBe('Size')
    expect(values(s)).toEqual([''])
    expect(s.combos).toEqual([expect.objectContaining({ variantId: 'v1', stockText: '4' })])
    const filled = addPreset(s, null, SIZE_PRESETS[0].sizes).draft
    expect(values(filled)).toEqual(['Youth XS', 'Youth S', 'Youth M', 'Youth L', 'Youth XL'])
    expect(comboOf(filled, 'Youth XS').variantId).toBe('v1')
  })

  it('a preset straight from no options switches too', () => {
    const d = addPreset(optionsDraftFrom(oneSize()), null, SIZE_PRESETS[1].sizes).draft
    expect(d.hasOptions).toBe(true)
    expect(values(d)).toEqual(['Adult S', 'Adult M', 'Adult L', 'Adult XL', 'Adult XXL'])
  })

  it('adds a preset without duplicating names, whatever their case', () => {
    const d = optionsDraftFrom(sized(['youth m', 'Adult S']))
    const next = addPreset(d, null, SIZE_PRESETS[0].sizes).draft
    expect(values(next)).toEqual(['youth m', 'Adult S', 'Youth XS', 'Youth S', 'Youth L', 'Youth XL'])
    expect(presetAdded(next, null, SIZE_PRESETS[0].sizes)).toBe(true)
    expect(presetAdded(next, null, SIZE_PRESETS[1].sizes)).toBe(false)
    expect(values(addPreset(next, null, SIZE_PRESETS[0].sizes).draft)).toEqual(values(next))
  })

  it('takes up to 40 sizes alone, as before, and says so', () => {
    const many = optionsDraftFrom(sized(Array.from({ length: 38 }, (_, i) => `S${i}`)))
    const r = addPreset(many, null, SIZE_PRESETS[0].sizes)
    expect(values(r.draft)).toHaveLength(40)
    expect(r.refused).toBe('Size can have up to 40 choices.')
    expect(values(addBlankValue(r.draft))).toHaveLength(40)
    expect(optionsProblems(r.draft).first).toBeNull()
  })

  it('takes up to 20 values in each of two or three options', () => {
    let d = optionsDraftFrom(sized(Array.from({ length: 25 }, (_, i) => `S${i}`)))
    d = addOption(d, 'Colour')
    d = addValues(d, d.options[1].key, ['Navy']).draft
    expect(optionsProblems(d).choices[d.options[0].key]).toBe('Size can have up to 20 choices.')
    const colours = addValues(d, d.options[1].key, Array.from({ length: 25 }, (_, i) => `C${i}`))
    expect(values(colours.draft, 1)).toHaveLength(8)
    expect(colours.refused).toBe('A product can have up to 200 combinations. This would make 225.')
  })

  it('adds, renames, moves and removes a size, keeping each one’s price and stock', () => {
    let d = optionsDraftFrom(sized(['Youth S', 'Youth M'], [{ stockQty: 3 }]))
    d = addBlankValue(d)
    expect(values(d)).toEqual(['Youth S', 'Youth M', ''])
    const key = d.options[0].values[2].key
    d = renameValue(d, d.options[0].key, key, 'Youth L')
    d = updateCombo(d, d.combos[2].key, { priceText: '20', stockText: '5' })
    expect(comboOf(d, 'Youth L')).toMatchObject({ priceText: '20', stockText: '5', variantId: null })
    d = moveValue(d, d.options[0].key, key, -1)
    expect(values(d)).toEqual(['Youth S', 'Youth L', 'Youth M'])
    expect(labels(d)).toEqual(['Youth S', 'Youth L', 'Youth M'])
    d = moveValue(d, d.options[0].key, d.options[0].values[0].key, -1)
    expect(values(d)).toEqual(['Youth S', 'Youth L', 'Youth M'])
    // Renaming keeps the stock: it's the same size.
    d = renameValue(d, d.options[0].key, keyOf(d, 'Youth S'), 'Youth Small')
    expect(comboOf(d, 'Youth Small')).toMatchObject({ variantId: 'v0', stockText: '3' })
    d = removeValue(d, d.options[0].key, key)
    expect(values(d)).toEqual(['Youth Small', 'Youth M'])
    expect(d.combos).toHaveLength(2)
  })

  it('adding a size from no options names the one size first instead of adding a second blank', () => {
    const d = addBlankValue(optionsDraftFrom(oneSize()))
    expect(d.hasOptions).toBe(true)
    expect(values(d)).toEqual([''])
  })

  it('keeps the last size and ordered sizes', () => {
    const one = optionsDraftFrom(sized(['Youth S']))
    expect(valueRemoveBlock(one, one.options[0].key, one.options[0].values[0].key)).toBe('A product needs at least one size.')
    expect(values(removeValue(one, one.options[0].key, one.options[0].values[0].key))).toHaveLength(1)
    const sold = optionsDraftFrom(sized(['Youth S', 'Youth M'], [{ soldCount: 2 }]))
    expect(valueRemoveBlock(sold, sold.options[0].key, keyOf(sold, 'Youth S'))).toBe('It has been ordered, so hide it instead.')
    expect(values(removeValue(sold, sold.options[0].key, keyOf(sold, 'Youth S')))).toHaveLength(2)
  })

  it('switching to no options keeps the first size, and switching back before saving brings the rest back', () => {
    const d = optionsDraftFrom(sized(['Youth S', 'Youth M'], [{ priceCents: 2000, stockQty: 5 }]))
    const none = switchToNoOptions(d)
    expect(none.hasOptions).toBe(false)
    expect(none.combos).toEqual([expect.objectContaining({ variantId: 'v0', priceText: '', stockText: '5' })])
    expect(setAsideCount(none)).toBe(1)
    const typed = updateCombo(none, 'v0', { stockText: '8' })
    const back = switchToChoices(typed)
    expect(values(back)).toEqual(['Youth S', 'Youth M'])
    expect(comboOf(back, 'Youth S')).toMatchObject({ priceText: '20.00', stockText: '8' })
  })

  it('checks names, prices and stock beside each size, in the server’s words', () => {
    let d = optionsDraftFrom(sized(['Youth M', 'youth m ', '']))
    d = updateCombo(d, 'v0', { priceText: '0.25', stockText: '-1' })
    const p = optionsProblems(d)
    expect(p.combos.v0).toEqual({ price: PRICE_PROBLEM, stock: 'Enter a whole number from 0 to 100,000, or leave it empty.' })
    expect(p.values[d.options[0].values[1].key]).toBe('Size has youth m twice.')
    expect(p.values[d.options[0].values[2].key]).toBe('Give this size a name.')
    expect(p.first).toBe('Size has youth m twice.')
    expect(optionsProblems(optionsDraftFrom(sized(['S', 'M']))).first).toBeNull()
    const d2 = optionsDraftFrom(sized(['S']))
    expect(optionsProblems(renameValue(d2, d2.options[0].key, d2.options[0].values[0].key, 'x'.repeat(41))).first).toBe('Keep size names to 40 characters.')
  })

  it('builds the PUT body: options and each combination’s values, ids kept, new ones without, empty boxes as null', () => {
    let d = optionsDraftFrom(sized(['Youth S']))
    d = addBlankValue(d)
    d = renameValue(d, d.options[0].key, d.options[0].values[1].key, ' Youth M ')
    d = updateCombo(d, d.combos[1].key, { priceText: '20', stockText: '15' })
    d = updateCombo(d, 'v0', { hidden: true })
    expect(optionsPayload(d)).toEqual({
      options: [{ name: 'Size', values: ['Youth S', 'Youth M'] }],
      variants: [
        { variantId: 'v0', optionValues: ['Youth S'], priceCents: null, stockQty: null, hidden: true },
        { optionValues: ['Youth M'], priceCents: 2000, stockQty: 15, hidden: false },
      ],
    })
    expect(optionsPayload(switchToNoOptions(d))).toEqual({ options: [], variants: [{ variantId: 'v0', optionValues: [], priceCents: null, stockQty: null, hidden: false }] })
  })

  it('knows when the options changed, reading "24" and "24.00" as the same price', () => {
    const p = sized(['Youth S', 'Youth M'], [{ priceCents: 2400 }])
    const d = optionsDraftFrom(p)
    expect(optionsDirty(d, p)).toBe(false)
    expect(optionsDirty(updateCombo(d, 'v0', { priceText: '24' }), p)).toBe(false)
    expect(optionsDirty(updateCombo(d, 'v0', { priceText: '24x' }), p)).toBe(true)
    expect(optionsDirty(updateCombo(d, 'v1', { stockText: '3' }), p)).toBe(true)
    expect(optionsDirty(moveValue(d, d.options[0].key, keyOf(d, 'Youth M'), -1), p)).toBe(true)
    expect(optionsDirty(renameOption(d, d.options[0].key, 'Fit'), p)).toBe(true)
    expect(optionsDirty(switchToChoices(switchToNoOptions(d)), p)).toBe(false)
    const one = oneSize()
    expect(optionsDirty(switchToNoOptions(switchToChoices(optionsDraftFrom(one))), one)).toBe(false)
  })

  it('removing a size and adding it back before saving gives it its id back', () => {
    const p = sized(['S', 'M'], [{}, { stockQty: 7 }])
    let d = optionsDraftFrom(p)
    d = removeValue(d, d.options[0].key, keyOf(d, 'M'))
    d = addValues(d, d.options[0].key, ['m']).draft
    expect(d.combos[1]).toMatchObject({ variantId: 'v1', stockText: '7' })
    expect(optionsDirty(renameValue(d, d.options[0].key, d.options[0].values[1].key, 'M'), p)).toBe(false)
  })
})

// ─── Two and three options ───────────────────────────────────────────

describe('options and their combinations', () => {
  it('reads every combination in order, the first option outermost', () => {
    const d = optionsDraftFrom(polo({ 'M/White': { stockQty: 4, priceCents: 2600 } }))
    expect(d.options.map((o) => o.name)).toEqual(['Size', 'Colour'])
    expect(labels(d)).toEqual(['S / Navy', 'S / White', 'M / Navy', 'M / White', 'L / Navy', 'L / White'])
    expect(comboOf(d, 'M / White')).toMatchObject({ variantId: 'M/White', stockText: '4', priceText: '26.00' })
    expect(optionsDirty(d, polo({ 'M/White': { stockQty: 4, priceCents: 2600 } }))).toBe(false)
    expect(draftWords(d)).toEqual({ one: 'combination', many: 'combinations' })
  })

  it('adding Colour keeps every size’s id, price and stock, and its second value makes new ones (no own price, not counted)', () => {
    let d = optionsDraftFrom(sized(['S', 'M'], [{ stockQty: 5 }, { priceCents: 2600 }]))
    d = addOption(d, 'Colour')
    expect(d.options.map((o) => o.name)).toEqual(['Size', 'Colour'])
    expect(d.combos).toHaveLength(2)
    const colour = d.options[1].key
    d = addValues(d, colour, ['Navy']).draft
    expect(labels(d)).toEqual(['S / Navy', 'M / Navy'])
    expect(d.combos.map((c) => [c.variantId, c.stockText, c.priceText])).toEqual([['v0', '5', ''], ['v1', '', '26.00']])
    d = addValues(d, colour, ['White']).draft
    expect(labels(d)).toEqual(['S / Navy', 'S / White', 'M / Navy', 'M / White'])
    expect(comboOf(d, 'S / White')).toMatchObject({ variantId: null, priceText: '', stockText: '', hidden: false })
    expect(optionsPayload(d).options).toEqual([{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['Navy', 'White'] }])
  })

  it('adding a value adds its combinations; removing one removes them; surviving ones keep their price and stock', () => {
    let d = optionsDraftFrom(polo({ 'L/Navy': { stockQty: 9 } }))
    d = addValues(d, d.options[1].key, ['Red']).draft
    expect(d.combos).toHaveLength(9)
    expect(labels(d).filter((l) => l.endsWith('Red'))).toEqual(['S / Red', 'M / Red', 'L / Red'])
    d = removeValue(d, d.options[0].key, keyOf(d, 'S'))
    expect(d.combos).toHaveLength(6)
    expect(comboOf(d, 'L / Navy')).toMatchObject({ variantId: 'L/Navy', stockText: '9' })
  })

  it('renaming an option or a value renames it everywhere, keeping every price and stock', () => {
    let d = optionsDraftFrom(polo({ 'S/Navy': { stockQty: 2 } }))
    d = renameValue(d, d.options[1].key, keyOf(d, 'Navy', 1), 'Navy blue')
    d = renameOption(d, d.options[1].key, 'Color')
    expect(comboOf(d, 'S / Navy blue')).toMatchObject({ variantId: 'S/Navy', stockText: '2' })
    expect(optionsPayload(d).variants[0]).toEqual({ variantId: 'S/Navy', optionValues: ['S', 'Navy blue'], priceCents: null, stockQty: 2, hidden: false })
  })

  it('moving an option changes the order of each label’s values, not the combinations', () => {
    let d = optionsDraftFrom(polo())
    d = moveOption(d, d.options[1].key, -1)
    expect(d.options.map((o) => o.name)).toEqual(['Colour', 'Size'])
    expect(labels(d).slice(0, 3)).toEqual(['Navy / S', 'Navy / M', 'Navy / L'])
    expect(comboOf(d, 'Navy / M').variantId).toBe('M/Navy')
  })

  it('removing an option keeps the combinations of its first value', () => {
    let d = optionsDraftFrom(polo({ 'S/Navy': { stockQty: 1 }, 'S/White': { stockQty: 8 } }))
    d = removeOption(d, d.options[1].key)
    expect(labels(d)).toEqual(['S', 'M', 'L'])
    expect(comboOf(d, 'S')).toMatchObject({ variantId: 'S/Navy', stockText: '1' })
  })

  it('won’t remove an option whose other values have been ordered, or the last one', () => {
    const d = optionsDraftFrom(polo({ 'M/White': { soldCount: 2 } }))
    expect(optionRemoveBlock(d, d.options[1].key)).toBe('More than one colour has been ordered, so it can’t be removed. Hide the ones you no longer sell.')
    expect(removeOption(d, d.options[1].key)).toBe(d)
    // Only Navy (the first) was ordered: Colour can go, the Navy ones stay.
    const navy = optionsDraftFrom(polo({ 'M/Navy': { soldCount: 2 } }))
    expect(optionRemoveBlock(navy, navy.options[1].key)).toBeNull()
    const one = optionsDraftFrom(sized(['S']))
    expect(optionRemoveBlock(one, one.options[0].key)).toBe('A product with choices needs at least one option.')
  })

  it('won’t remove a value with an ordered combination: it can be hidden', () => {
    const d = optionsDraftFrom(polo({ 'M/White': { soldCount: 1 } }))
    expect(valueRemoveBlock(d, d.options[1].key, keyOf(d, 'White', 1))).toBe('It has been ordered, so hide it instead.')
    expect(valueRemoveBlock(d, d.options[0].key, keyOf(d, 'S'))).toBeNull()
  })

  it('adds values typed with commas, once each, and says what was already there', () => {
    const d = optionsDraftFrom(polo())
    const r = addValues(d, d.options[1].key, ['red', ' Green ', 'navy', 'Red'])
    expect(values(r.draft, 1)).toEqual(['Navy', 'White', 'red', 'Green'])
    expect(r.refused).toBe('navy is already there.')
    expect(addValues(d, d.options[1].key, ['  ']).draft).toBe(d)
  })

  it('never makes more than 200 combinations, saying how many it would have made', () => {
    let d = optionsDraftFrom(sized(Array.from({ length: 20 }, (_, i) => `S${i}`)))
    d = addOption(d, 'Colour')
    d = addValues(d, d.options[1].key, Array.from({ length: 10 }, (_, i) => `C${i}`)).draft
    expect(combinationCount(d.options)).toBe(200)
    const more = addValues(d, d.options[1].key, ['One more'])
    expect(more.refused).toBe('A product can have up to 200 combinations. This would make 220.')
    expect(more.draft).toBe(d)
    expect(tooManyCombinations(240)).toBe('A product can have up to 200 combinations. This would make 240.')
  })

  it('takes up to three options', () => {
    let d = optionsDraftFrom(polo())
    d = addOption(d, 'Fit')
    expect(d.options).toHaveLength(3)
    expect(addOption(d, 'Fourth').options).toHaveLength(3)
  })

  it('checks each option in the server’s words', () => {
    let d = optionsDraftFrom(polo())
    d = addOption(d, ' colour ')
    const p = optionsProblems(d)
    expect(p.options[d.options[2].key]).toBe('You have two options called colour.')
    d = renameOption(d, d.options[2].key, '')
    expect(optionsProblems(d).options[d.options[2].key]).toBe('Every option needs a name.')
    d = renameOption(d, d.options[2].key, 'Fit')
    expect(optionsProblems(d).options[d.options[2].key]).toBeUndefined()
    expect(optionsProblems(d).choices[d.options[2].key]).toBe('Give Fit at least one choice.')
    expect(optionsProblems(d).first).toBe('Give Fit at least one choice.')
    d = renameOption(d, d.options[2].key, 'x'.repeat(21))
    expect(optionsProblems(d).options[d.options[2].key]).toBe('Keep each option’s name to 20 characters.')
    expect(optionsProblems(optionsDraftFrom(polo())).first).toBeNull()
    const nd = optionsDraftFrom(polo())
    expect(optionsProblems(renameValue(nd, nd.options[1].key, keyOf(nd, 'White', 1), 'navy')).first).toBe('Colour has navy twice.')
  })

  it('reads a combination missing from the product as hidden and never offered, sent only once shown', () => {
    const p = polo()
    const gap = { ...p, variants: p.variants.filter((v) => v.variantId !== 'L/White') }
    const d = optionsDraftFrom(gap)
    const missing = comboOf(d, 'L / White')
    expect(missing).toMatchObject({ variantId: null, hidden: true, absent: true })
    expect(optionsDirty(d, gap)).toBe(false)
    expect(optionsPayload(d).variants).toHaveLength(5)
    const shown = updateCombo(d, missing.key, { hidden: false })
    expect(optionsDirty(shown, gap)).toBe(true)
    expect(optionsPayload(shown).variants).toHaveLength(6)
  })

  it('keeps a saved variant that fits no combination out of the body, and says so', () => {
    const p = polo()
    const orphan = { ...p, variants: [...p.variants, variant({ variantId: 'old', label: 'XL / Navy', optionValues: ['XL', 'Navy'], soldCount: 3, hidden: true, sortOrder: 9 })] }
    const d = optionsDraftFrom(orphan)
    expect(keptVariants(d)).toEqual([{ variantId: 'old', label: 'XL / Navy', soldCount: 3 }])
    expect(optionsPayload(d).variants.map((v) => v.variantId)).not.toContain('old')
    expect(optionsDirty(d, orphan)).toBe(false)
    // Its value back: its id comes back too.
    const back = addValues(d, d.options[0].key, ['XL']).draft
    expect(comboOf(back, 'XL / Navy').variantId).toBe('old')
    expect(keptVariants(back)).toEqual([])
  })

  it('treats a removed combination kept hidden as removed: not in the grid, never sent', () => {
    const p = polo()
    // The server keeps an ordered combination it removed, hidden, with its values as they were (or none),
    // renamed "(removed)" when a listed one takes its label.
    const gone = {
      ...p,
      variants: [
        ...p.variants,
        variant({ variantId: 'gone1', label: 'S / Navy (removed)', optionValues: ['S', 'Navy'], hidden: true, soldCount: 2, sortOrder: 20 }),
        variant({ variantId: 'gone2', label: 'XS / Red', optionValues: [], hidden: true, soldCount: 1, sortOrder: 21 }),
      ],
    }
    const d = optionsDraftFrom(gone)
    expect(d.combos).toHaveLength(6)
    expect(comboOf(d, 'S / Navy').variantId).toBe('S/Navy')
    expect(keptVariants(d).map((k) => k.variantId)).toEqual(['gone1', 'gone2'])
    expect(optionsPayload(d).variants.map((x) => x.variantId)).not.toContain('gone1')
    expect(optionsPayload(d).variants.map((x) => x.variantId)).not.toContain('gone2')
    expect(optionsDirty(d, gone)).toBe(false)
  })

  it('moves a chip to another place', () => {
    const d = optionsDraftFrom(polo())
    const moved = placeValue(d, d.options[0].key, keyOf(d, 'L'), 0)
    expect(values(moved)).toEqual(['L', 'S', 'M'])
    expect(labels(moved)[0]).toBe('L / Navy')
  })
})

describe('the grid', () => {
  it('groups by the first option and filters by one value', () => {
    const d = optionsDraftFrom(polo())
    const groups = comboGroups(d, d.combos)
    expect(groups.map((g) => [g.title, g.combos.length])).toEqual([['S', 2], ['M', 2], ['L', 2]])
    const navy = filterCombos(d, { optionKey: d.options[1].key, valueKey: keyOf(d, 'Navy', 1) })
    expect(navy.map((c) => comboLabel(d, c))).toEqual(['S / Navy', 'M / Navy', 'L / Navy'])
    expect(filterCombos(d, null)).toHaveLength(6)
  })

  it('sets every price, every stock, or hides what’s shown', () => {
    const d = optionsDraftFrom(polo())
    const navy = filterCombos(d, { optionKey: d.options[1].key, valueKey: keyOf(d, 'Navy', 1) }).map((c) => c.key)
    const priced = updateCombos(d, navy, { priceText: '26', stockText: '10' })
    expect(priced.combos.filter((c) => c.priceText === '26').map((c) => comboLabel(d, c))).toEqual(['S / Navy', 'M / Navy', 'L / Navy'])
    const hidden = updateCombos(d, navy, { hidden: true })
    expect(hidden.combos.filter((c) => c.hidden)).toHaveLength(3)
  })

  it('knows which one-tap fills an option offers', () => {
    expect(optionKind('Size')).toBe('size')
    expect(optionKind('Sizes')).toBe('size')
    expect(optionKind('Colour')).toBe('colour')
    expect(optionKind('color')).toBe('colour')
    expect(optionKind('Fit')).toBeNull()
    expect(colourSwatch(' royal  Blue ')).toBe('#1d4ed8')
    expect(colourSwatch('Plaid')).toBeNull()
  })
})

// ─── Choosing ────────────────────────────────────────────────────────

describe('choosing a combination by its options', () => {
  type V = { id: string; optionValues: string[]; open: boolean; out?: boolean }
  const v = (id: string, open = true, out = false): V => ({ id, optionValues: id.split('/'), open, out })
  // No White in L; M/Navy sold out; S/White hidden (not listed).
  const variants = [v('S/Navy'), v('M/Navy', false, true), v('M/White'), v('L/Navy'), v('XL/Navy', false, true)]
  const can = (x: V) => x.open
  const out = (x: V) => Boolean(x.out)

  it('finds the combination once every option is chosen', () => {
    expect(chosenVariant(variants, ['M', 'White'])?.id).toBe('M/White')
    expect(chosenVariant(variants, ['M', null])).toBeNull()
    expect(chosenVariant(variants, ['L', 'White'])).toBeNull()
    expect(compatibleVariants(variants, ['M', null]).map((x) => x.id)).toEqual(['M/Navy', 'M/White'])
    expect(firstUnchosen(['M', null])).toBe(1)
    expect(firstUnchosen(['M', 'Navy'])).toBe(-1)
  })

  it('greys a choice that leads nowhere, saying sold out when that is why', () => {
    // With M chosen: Navy is sold out there but can be had in another size.
    expect(choiceState(variants, ['M', null], 1, 'Navy', can, out)).toEqual({ open: false, reachable: true, soldOut: true })
    expect(choiceState(variants, ['M', null], 1, 'White', can, out)).toEqual({ open: true, reachable: true, soldOut: false })
    // With White chosen: L has no White at all (not sold out, just not offered).
    expect(choiceState(variants, [null, 'White'], 0, 'L', can, out)).toEqual({ open: false, reachable: true, soldOut: false })
    // XL can't be had in anything: off, and sold out.
    expect(choiceState(variants, [null, null], 0, 'XL', can, out)).toEqual({ open: false, reachable: false, soldOut: true })
  })

  it('a tap clears the choices in its way', () => {
    expect(pickChoice(variants, ['M', null], 1, 'White', can)).toEqual(['M', 'White'])
    expect(pickChoice(variants, ['M', 'White'], 1, 'Navy', can)).toEqual([null, 'Navy'])
    expect(pickChoice(variants, ['L', 'Navy'], 0, 'M', can)).toEqual(['M', null])
  })

  it('starts on the only combination that can be ordered, or with the only open value of an option', () => {
    const options = [{ name: 'Size', values: ['S', 'M'] }, { name: 'Colour', values: ['Navy', 'White'] }]
    expect(startingChoices(options, [v('S/Navy'), v('M/Navy', false)], can)).toEqual(['S', 'Navy'])
    expect(startingChoices(options, [v('S/Navy'), v('M/Navy'), v('M/White', false)], can)).toEqual([null, 'Navy'])
    expect(startingChoices(options, [v('S/Navy'), v('M/White')], can)).toEqual([null, null])
    expect(startingChoices([], [], can)).toEqual([])
  })

  it('shows the photo tied to a value, and offers the values to tie one to', () => {
    const images = [{ optionIndex: null, optionValue: null }, { optionIndex: 1, optionValue: 'White' }, { optionIndex: 1, optionValue: 'Navy' }]
    expect(photoForValue(images, 1, 'Navy')).toBe(2)
    expect(photoForValue(images, 0, 'Navy')).toBe(-1)
    const options = [{ name: 'Size', values: ['S'] }, { name: 'Colour', values: ['Navy', 'White'] }]
    expect(photoTie(images[2], options)).toEqual({ index: 1, value: 'Navy' })
    expect(photoTie({ optionIndex: 1, optionValue: 'Red' }, options)).toBeNull()
    expect(photoTie(images[0], options)).toBeNull()
    expect(photoTieChoices(options)).toEqual([{ option: 'Size', index: 0, values: ['S'] }, { option: 'Colour', index: 1, values: ['Navy', 'White'] }])
    expect(readTieValue(tieValue(1, 'Royal blue'))).toEqual({ optionIndex: 1, optionValue: 'Royal blue' })
    expect(readTieValue('')).toEqual({ optionIndex: null, optionValue: null })
    // Sizes alone: no "This shows…".
    expect(photoTieOffered([{ name: 'Size', values: ['S'] }])).toBe(false)
    expect(photoTieOffered(options)).toBe(true)
    expect(photoTieOffered([{ name: 'Style', values: ['Crew', 'V-neck'] }])).toBe(true)
    expect(photoTieOffered([])).toBe(false)
  })
})

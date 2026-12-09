'use client'

// The product editor's "Options and stock" (slice 6, was "Sizes and stock").
// No options (one variant, its stock), or it comes in choices:
//
// - One option (most products: Size) reads and works exactly as sizes did:
//   the presets, "Add a size", and a row per size with its name, own price,
//   stock, hide, order and remove. Quiet links under it add a colour or
//   another option, or rename the option.
// - Two or three options: each option is a card with its name and its values
//   as chips (type and press Enter, drag or ‹ › to reorder, × to remove, tap
//   to rename); Size offers the presets and Colour the common colours. Under
//   them, the grid of combinations, grouped by the first option, with a
//   filter by one value, Set every price and Set every stock for what's
//   shown, and a header that stays on screen. An empty price is the
//   product's; an empty stock isn't counted, so nothing has to be filled in.
//
// Slice 8: once the product has a staff price, or a combination has one, a
// Staff price column appears beside Own price (empty uses the product's).
//
// Everything here edits the draft; the editor's Save sends it.

import React, { useRef, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon, EyeSlashIcon, PencilSquareIcon, PlusIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { inputClass } from '@/components/shared/modalKit'
import { centsToInput, parseDollars } from '@/lib/paymentField'
import {
  COMMON_COLOURS,
  LOW_STOCK_MAX,
  MAX_COMBINATIONS,
  MAX_OPTIONS,
  maxValuesFor,
  OPTION_NAME_MAX,
  PRICE_PROBLEM,
  SIZE_PRESETS,
  STOCK_TEXT_PROBLEM,
  VALUE_MAX,
  isValidPrice,
  optionWord,
  priceFromText,
  stockFromText,
  stockToneAt,
} from '@/lib/shop'
import {
  FILTER_FROM,
  addBlankValue,
  addOption,
  addPreset,
  addValues,
  comboGroups,
  comboValues,
  filterCombos,
  moveOption,
  moveValue,
  optionKind,
  optionRemoveBlock,
  placeValue,
  presetAdded,
  removeOption,
  removeValue,
  renameOption,
  renameValue,
  setAsideCount,
  switchToChoices,
  switchToNoOptions,
  updateCombo,
  updateCombos,
  valueRemoveBlock,
  draftWords,
  type ComboDraft,
  type ComboFilter,
  type OptionDraft,
  type OptionsDraft,
  type OptionsProblems,
} from '@/lib/shopOptions'
import { ErrorBanner, FieldError, MoveButtons, invalidClass } from './shopUi'

interface Props {
  draft: OptionsDraft
  onChange: (next: OptionsDraft) => void
  /** Shown once a save has been tried. */
  problems: OptionsProblems | null
  /** The server refused the options. */
  serverError: string | null
  /** The product's price as typed, shown where a combination has no price of its own. */
  productPriceText: string
  /** Slice 8: the product's staff price as typed ('' for none), shown where a combination has none of its own. */
  productStaffText?: string
  /** While they are being saved. */
  disabled: boolean
  /** The school's low mark, for colouring a stock box (3 when not known). */
  lowAt?: number
}

const STOCK_TONE: Record<string, string> = {
  low: '!border-amber-300 !bg-amber-50',
  out: '!border-rose-200 !bg-rose-50',
}

const stockBox = (text: string, lowAt: number) => {
  const t = text.trim()
  if (!/^\d+$/.test(t)) return ''
  return STOCK_TONE[stockToneAt(Number(t), lowAt)] ?? ''
}

const chipButton =
  'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40'
const quietLink =
  'inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-cyan-700 transition-colors hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-40'
/** Slice 8: the Staff price column shows once the product or any combination has a staff price. */
const showsStaff = (draft: OptionsDraft, productStaffText = ''): boolean =>
  productStaffText.trim() !== '' || draft.combos.some((c) => (c.staffPriceText ?? '').trim() !== '')

/** What an empty staff box means: the product's staff price, when it reads as one. */
const staffPlaceholder = (productStaffText = ''): string => {
  const cents = parseDollars(productStaffText)
  return isValidPrice(cents) ? centsToInput(cents) : ''
}

const iconButton =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent'

/** Puts the cursor in a box once it exists (a size just added, an option just made). */
function useFocusNext() {
  const next = useRef<string | null>(null)
  const ref = (key: string) => (el: HTMLInputElement | null) => {
    if (el && next.current === key) {
      next.current = null
      el.focus()
    }
  }
  return { want: (key: string | null) => { next.current = key }, ref }
}

export default function ProductOptions(props: Props) {
  const { draft, onChange, disabled } = props
  const focus = useFocusNext()

  const choose = () => {
    const next = switchToChoices(draft)
    focus.want(next.options[0]?.values.find((v) => !v.text.trim())?.key ?? null)
    onChange(next)
  }

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <legend className="sr-only">Options and stock</legend>
      <div role="radiogroup" aria-label="Does it come in choices?" className="flex flex-col gap-2 sm:flex-row sm:gap-6">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="radio"
            name="has-options"
            checked={!draft.hasOptions}
            onChange={() => onChange(switchToNoOptions(draft))}
            className="h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          <span>No options <span className="text-slate-400">· an agenda, a tie</span></span>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="radio" name="has-options" checked={draft.hasOptions} onChange={choose} className="h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500" />
          <span><span className="font-medium">It comes in choices</span> <span className="text-slate-400">· sizes, colours</span></span>
        </label>
      </div>

      {!draft.hasOptions ? (
        <OneVariant {...props} />
      ) : draft.options.length <= 1 ? (
        <OneOption {...props} focus={focus} />
      ) : (
        <ManyOptions {...props} focus={focus} />
      )}
      <ErrorBanner message={props.serverError} />
    </fieldset>
  )
}

type Focus = ReturnType<typeof useFocusNext>

// ─── No options ──────────────────────────────────────────────────────

function OneVariant({ draft, onChange, problems, lowAt = LOW_STOCK_MAX }: Props) {
  const one = draft.combos[0]
  if (!one) return null
  const problem = problems?.combos[one.key]?.stock
  const aside = setAsideCount(draft)
  const words = draftWords(draft.setAside ?? { options: [] })
  return (
    <div>
      <label htmlFor="one-size-stock" className="mb-1.5 block text-sm font-medium text-slate-700">In stock</label>
      <input
        id="one-size-stock"
        value={one.stockText}
        onChange={(e) => onChange(updateCombo(draft, one.key, { stockText: e.target.value }))}
        inputMode="numeric"
        placeholder="Not counted"
        aria-invalid={Boolean(problem)}
        className={`${inputClass} !w-40 tabular-nums ${stockBox(one.stockText, lowAt)} ${invalidClass(Boolean(problem))}`}
      />
      <FieldError message={problem} />
      <p className="mt-1 text-xs text-slate-500">Leave it empty for something that’s always available. A number counts down as it sells.</p>
      {aside > 0 && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Saving removes the other {aside} {aside === 1 ? words.one : words.many}. Choose “It comes in choices” again to keep them.
        </p>
      )}
    </div>
  )
}

// ─── One option: today's sizes table ─────────────────────────────────

/** The one-tap fills an option offers: the size presets for Size, the common colours for Colour. */
function Fills({ draft, option, onChange, onFilled, label = 'Fill in a common run:', blankIsSize = false }: { draft: OptionsDraft; option: OptionDraft; onChange: (d: OptionsDraft) => void; onFilled?: (d: OptionsDraft) => void; label?: string; blankIsSize?: boolean }) {
  // A product's one option with no name yet is its sizes; a second one with no name is nothing yet.
  const kind = optionKind(option.name) ?? (blankIsSize && !option.name.trim() ? 'size' : null)
  const [note, setNote] = useState<string | null>(null)
  if (!kind) return null
  const full = option.values.length >= maxValuesFor(draft.options.length)
  const apply = (values: readonly string[]) => {
    const { draft: next, refused } = addPreset(draft, option.key, values)
    setNote(refused)
    ;(onFilled ?? onChange)(next)
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">{kind === 'size' ? label : 'Common colours:'}</span>
        {kind === 'size'
          ? SIZE_PRESETS.map((preset) => {
              const added = presetAdded(draft, option.key, preset.sizes)
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => apply(preset.sizes)}
                  disabled={added || full}
                  title={added ? 'Already in the list' : `Adds ${preset.sizes.join(', ')}`}
                  className={`${chipButton} border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-100`}
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  {preset.label}
                </button>
              )
            })
          : COMMON_COLOURS.filter((c) => !option.values.some((v) => v.text.trim().toLowerCase() === c.toLowerCase())).map((colour) => (
              <button key={colour} type="button" onClick={() => apply([colour])} disabled={full} className={`${chipButton} border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100`}>
                <PlusIcon className="h-3.5 w-3.5" />
                {colour}
              </button>
            ))}
      </div>
      {note && <p className="text-xs font-medium text-amber-700" role="status">{note}</p>}
    </div>
  )
}

function OneOption({ draft, onChange, problems, productPriceText, productStaffText = '', lowAt = LOW_STOCK_MAX, focus }: Props & { focus: Focus }) {
  const option = draft.options[0]
  const [renaming, setRenaming] = useState(false)
  if (!option) return null
  const word = optionWord(option.name || 'Size')
  const name = option.name.trim() || 'Size'
  const nameProblem = problems?.options[option.key] ?? null
  // None at all reads "Add at least one size." below; too many, here.
  const choicesProblem = option.values.length > 0 ? problems?.choices[option.key] ?? null : null
  const rows = option.values.map((v) => ({ value: v, combo: draft.combos.find((c) => c.picks[option.key] === v.key) ?? null }))
  const showSold = draft.combos.some((c) => c.soldCount > 0)
  const productCents = parseDollars(productPriceText)
  const pricePlaceholder = isValidPrice(productCents) ? centsToInput(productCents) : ''
  const most = maxValuesFor(draft.options.length)
  const full = option.values.length >= most
  const staff = showsStaff(draft, productStaffText)
  // Whole class names, so Tailwind sees each one.
  const cols = staff
    ? showSold ? 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7rem_3rem_auto]' : 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7rem_auto]'
    : showSold ? 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_3rem_auto]' : 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_auto]'

  const addAnother = (optionName: string) => {
    const next = addOption(draft, optionName)
    focus.want(optionName ? null : next.options[next.options.length - 1]?.key ?? null)
    onChange(next)
  }
  const fill = (next: OptionsDraft) => {
    focus.want(next.options[0]?.values.find((v) => !v.text.trim())?.key ?? null)
    onChange(next)
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Fills draft={draft} option={option} onChange={onChange} onFilled={fill} blankIsSize />
        <button
          type="button"
          onClick={() => {
            const next = addBlankValue(draft, option.key)
            focus.want(next.options[0]?.values[next.options[0].values.length - 1]?.key ?? null)
            onChange(next)
          }}
          disabled={full}
          className={`${chipButton} border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
        >
          <PlusIcon className="h-3.5 w-3.5" />
          Add {/^[aeiou]/i.test(word) ? 'an' : 'a'} {word}
        </button>
      </div>

      <div>
        <div className={`hidden gap-3 border-b border-slate-100 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 sm:grid ${cols}`}>
          <span>{name}<span className="ml-0.5 text-rose-500">*</span></span>
          <span>Own price</span>
          {staff && <span>Staff price</span>}
          <span>In stock</span>
          {showSold && <span className="text-right">Sold</span>}
          <span className="w-[8.5rem]"><span className="sr-only">Hide, order and remove</span></span>
        </div>
        <ul className="divide-y divide-slate-100">
          {rows.map(({ value, combo }, i) => {
            const vp = problems?.values[value.key]
            const cp = combo ? problems?.combos[combo.key] : undefined
            const label = value.text.trim() || `${word} ${i + 1}`
            const block = valueRemoveBlock(draft, option.key, value.key)
            return (
              <li key={value.key} className={`grid grid-cols-2 gap-x-3 gap-y-2 py-3 sm:items-start ${cols}`}>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor={`value-${value.key}`} className="sr-only">{name} {i + 1} name</label>
                  <input
                    id={`value-${value.key}`}
                    ref={focus.ref(value.key)}
                    value={value.text}
                    onChange={(e) => onChange(renameValue(draft, option.key, value.key, e.target.value))}
                    maxLength={VALUE_MAX}
                    placeholder={`${name} name`}
                    aria-invalid={Boolean(vp)}
                    className={`${inputClass} ${combo?.hidden ? 'text-slate-400 line-through' : ''} ${invalidClass(Boolean(vp))}`}
                  />
                  <FieldError message={vp} />
                  {combo?.hidden && <p className="mt-1 text-xs text-slate-500">Hidden from families.</p>}
                </div>
                {combo && (
                  <>
                    <PriceBox combo={combo} draft={draft} onChange={onChange} placeholder={pricePlaceholder} problem={cp?.price} label="Own price" />
                    {staff && <StaffBox combo={combo} draft={draft} onChange={onChange} placeholder={staffPlaceholder(productStaffText)} problem={cp?.staff} label="Staff price" />}
                    <StockBox combo={combo} draft={draft} onChange={onChange} lowAt={lowAt} problem={cp?.stock} label="In stock" />
                    {showSold && <div className="hidden pt-2.5 text-right text-sm tabular-nums text-slate-600 sm:block">{combo.soldCount}</div>}
                  </>
                )}
                {/* With the staff column, a phone puts these beside In stock, not on a row of their own. */}
                <div className={`${staff ? 'col-span-1 self-end pb-1.5' : 'col-span-2'} flex items-center justify-end gap-0.5 sm:col-span-1 sm:self-auto sm:pb-0 sm:pt-1`}>
                  {combo && <HideButton combo={combo} name={label} draft={draft} onChange={onChange} />}
                  <MoveButtons name={label} onMove={(d) => onChange(moveValue(draft, option.key, value.key, d))} canUp={i > 0} canDown={i < rows.length - 1} />
                  <button
                    type="button"
                    onClick={() => onChange(removeValue(draft, option.key, value.key))}
                    disabled={Boolean(block)}
                    aria-label={`Remove ${label}`}
                    title={block ?? `Remove this ${word}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      {problems?.general && <FieldError message={problems.general} />}
      {choicesProblem && <FieldError message={choicesProblem} />}
      <p className="text-xs text-slate-500">
        Leave “In stock” empty for {/^[aeiou]/i.test(word) ? 'an' : 'a'} {word} that’s always available, and “Own price”{staff ? ' or “Staff price”' : ''} empty to use the product’s. {/^[aeiou]/i.test(word) ? 'An' : 'A'} {word} that has been ordered can be hidden, not removed.
        {full && ` That’s ${most} ${draftWords(draft).many}, the most a product can have.`}
      </p>

      {renaming || nameProblem ? (
        <div className="flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
          <div className="min-w-0 flex-1 sm:max-w-xs">
            <label htmlFor={`option-${option.key}`} className="mb-1 block text-xs font-medium text-slate-600">What it comes in</label>
            <input
              id={`option-${option.key}`}
              value={option.name}
              autoFocus={renaming}
              onChange={(e) => onChange(renameOption(draft, option.key, e.target.value))}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setRenaming(false) } }}
              maxLength={OPTION_NAME_MAX}
              placeholder="Size"
              aria-invalid={Boolean(nameProblem)}
              className={`${inputClass} bg-white ${invalidClass(Boolean(nameProblem))}`}
            />
            <FieldError message={nameProblem} />
          </div>
          <button type="button" onClick={() => setRenaming(false)} disabled={!option.name.trim()} className={`${quietLink} !min-h-10 !text-sm`}>Done</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-slate-100 pt-2">
          <span className="text-xs text-slate-500">It also comes in</span>
          {optionKind(option.name) !== 'colour' && (
            <button type="button" onClick={() => addAnother('Colour')} className={quietLink}><PlusIcon className="h-3.5 w-3.5" />Colours</button>
          )}
          <button type="button" onClick={() => addAnother('')} className={quietLink}><PlusIcon className="h-3.5 w-3.5" />Another option</button>
          <span className="flex-1" />
          <button type="button" onClick={() => setRenaming(true)} className={`${quietLink} text-slate-500`}><PencilSquareIcon className="h-3.5 w-3.5" />Rename “{name}”</button>
        </div>
      )}
    </>
  )
}

/** A box's label: the short word on a phone (no header row there), the whole name for a screen reader. */
function BoxLabel({ htmlFor, short, label, bare = false }: { htmlFor: string; short: string; label: string; bare?: boolean }) {
  if (bare) return <label htmlFor={htmlFor} className="sr-only">{label}</label>
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-slate-500 sm:sr-only">
      <span aria-hidden="true" className={short === label ? '' : 'sm:hidden'}>{short}</span>
      {short !== label && <span className="sr-only">{label}</span>}
    </label>
  )
}

function PriceBox({ combo, draft, onChange, placeholder, problem, label, dense = false }: { combo: ComboDraft; draft: OptionsDraft; onChange: (d: OptionsDraft) => void; placeholder: string; problem?: string; label: string; dense?: boolean }) {
  return (
    <div>
      <BoxLabel htmlFor={`price-${combo.key}`} short="Own price" label={label} bare={dense} />
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
        <input
          id={`price-${combo.key}`}
          value={combo.priceText}
          onChange={(e) => onChange(updateCombo(draft, combo.key, { priceText: e.target.value }))}
          inputMode="decimal"
          placeholder={placeholder}
          aria-invalid={Boolean(problem)}
          className={`${inputClass} pl-6 tabular-nums ${dense ? 'sm:!py-1.5' : ''} ${invalidClass(Boolean(problem))}`}
        />
      </div>
      <FieldError message={problem} />
    </div>
  )
}

/** Slice 8: a combination's own staff price; empty uses the product's. */
function StaffBox({ combo, draft, onChange, placeholder, problem, label, dense = false }: { combo: ComboDraft; draft: OptionsDraft; onChange: (d: OptionsDraft) => void; placeholder: string; problem?: string; label: string; dense?: boolean }) {
  return (
    <div>
      <BoxLabel htmlFor={`staff-${combo.key}`} short="Staff price" label={label} bare={dense} />
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-teal-500">$</span>
        <input
          id={`staff-${combo.key}`}
          value={combo.staffPriceText ?? ''}
          onChange={(e) => onChange(updateCombo(draft, combo.key, { staffPriceText: e.target.value }))}
          inputMode="decimal"
          placeholder={placeholder}
          aria-invalid={Boolean(problem)}
          className={`${inputClass} pl-6 tabular-nums placeholder:text-teal-300 ${dense ? 'sm:!py-1.5' : ''} ${invalidClass(Boolean(problem))}`}
        />
      </div>
      <FieldError message={problem} />
    </div>
  )
}

function StockBox({ combo, draft, onChange, lowAt, problem, label, dense = false }: { combo: ComboDraft; draft: OptionsDraft; onChange: (d: OptionsDraft) => void; lowAt: number; problem?: string; label: string; dense?: boolean }) {
  return (
    <div>
      <BoxLabel htmlFor={`stock-${combo.key}`} short="In stock" label={label} bare={dense} />
      <input
        id={`stock-${combo.key}`}
        value={combo.stockText}
        onChange={(e) => onChange(updateCombo(draft, combo.key, { stockText: e.target.value }))}
        inputMode="numeric"
        placeholder="Not counted"
        aria-invalid={Boolean(problem)}
        className={`${inputClass} tabular-nums ${dense ? 'max-sm:!px-2.5 max-sm:placeholder:text-xs sm:!py-1.5' : ''} ${stockBox(combo.stockText, lowAt)} ${invalidClass(Boolean(problem))}`}
      />
      <FieldError message={problem} />
    </div>
  )
}

function HideButton({ combo, name, draft, onChange }: { combo: ComboDraft; name: string; draft: OptionsDraft; onChange: (d: OptionsDraft) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(updateCombo(draft, combo.key, { hidden: !combo.hidden }))}
      aria-pressed={combo.hidden}
      aria-label={combo.hidden ? `Show ${name}` : `Hide ${name}`}
      title={combo.hidden ? 'Show it to families' : 'Hide it from families'}
      className={`${iconButton} ${combo.hidden ? '!text-slate-400' : ''}`}
    >
      {combo.hidden ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
    </button>
  )
}

// ─── Two or three options: the cards and the grid ────────────────────

function ManyOptions({ draft, onChange, problems, productPriceText, productStaffText = '', lowAt = LOW_STOCK_MAX, focus }: Props & { focus: Focus }) {
  const add = () => {
    const next = addOption(draft, '')
    focus.want(next.options[next.options.length - 1]?.key ?? null)
    onChange(next)
  }
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {draft.options.map((o, i) => (
          <OptionCard key={o.key} draft={draft} option={o} index={i} onChange={onChange} problem={problems?.options[o.key] ?? null} problems={problems} focus={focus} />
        ))}
        {draft.options.length < MAX_OPTIONS && (
          <button type="button" onClick={add} className={`${chipButton} border-dashed border-cyan-300 bg-white text-cyan-800 hover:bg-cyan-50`}>
            <PlusIcon className="h-3.5 w-3.5" />Add another option
          </button>
        )}
        {problems?.general && <FieldError message={problems.general} />}
      </div>
      <CombinationGrid draft={draft} onChange={onChange} problems={problems} productPriceText={productPriceText} productStaffText={productStaffText} lowAt={lowAt} />
    </div>
  )
}

function OptionCard({ draft, option, index, onChange, problem, problems, focus }: { draft: OptionsDraft; option: OptionDraft; index: number; onChange: (d: OptionsDraft) => void; problem: string | null; problems: OptionsProblems | null; focus: Focus }) {
  const [typed, setTyped] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ key: string; text: string } | null>(null)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const name = option.name.trim() || `Option ${index + 1}`
  const removeBlock = optionRemoveBlock(draft, option.key)
  const full = option.values.length >= maxValuesFor(draft.options.length)
  const choicesProblem = problems?.choices[option.key] ?? null
  const valueProblem = option.values.map((v) => problems?.values[v.key]).find(Boolean)

  const addTyped = (text: string) => {
    const parts = text.split(',')
    const { draft: next, refused } = addValues(draft, option.key, parts)
    setNote(refused)
    if (next !== draft) onChange(next)
    setTyped('')
  }
  const commitEdit = () => {
    if (!editing) return
    const t = editing.text.trim()
    if (t) onChange(renameValue(draft, option.key, editing.key, t))
    setEditing(null)
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 sm:p-4" aria-label={`Option ${index + 1}: ${name}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <label htmlFor={`option-${option.key}`} className="sr-only">Option {index + 1} name</label>
          <input
            id={`option-${option.key}`}
            ref={focus.ref(option.key)}
            value={option.name}
            onChange={(e) => onChange(renameOption(draft, option.key, e.target.value))}
            maxLength={OPTION_NAME_MAX}
            placeholder={index === 0 ? 'Size' : 'Colour'}
            aria-invalid={Boolean(problem)}
            className={`${inputClass} bg-white font-medium ${invalidClass(Boolean(problem))}`}
          />
        </div>
        <span className="flex shrink-0 items-center">
          <MoveButtons name={name} onMove={(d) => onChange(moveOption(draft, option.key, d))} canUp={index > 0} canDown={index < draft.options.length - 1} upLabel="Move this option up" downLabel="Move this option down" />
          <button
            type="button"
            onClick={() => onChange(removeOption(draft, option.key))}
            disabled={Boolean(removeBlock)}
            aria-label={`Remove the option ${name}`}
            title={removeBlock ?? 'Remove this option'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </span>
      </div>

      <ul className="mt-3 flex flex-wrap items-center gap-1.5" aria-label={`${name}’s choices`}>
        {option.values.map((v, i) => {
          const block = valueRemoveBlock(draft, option.key, v.key)
          const bad = Boolean(problems?.values[v.key])
          if (editing?.key === v.key) {
            return (
              <li key={v.key} className="inline-flex items-center gap-0.5 rounded-full border border-cyan-400 bg-white py-0.5 pl-1 pr-1 ring-2 ring-cyan-100">
                <button type="button" className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(moveValue(draft, option.key, v.key, -1))} aria-label={`Move ${v.text} earlier`}>
                  <ChevronLeftIcon className="h-3.5 w-3.5" />
                </button>
                <input
                  autoFocus
                  value={editing.text}
                  onChange={(e) => setEditing({ key: v.key, text: e.target.value })}
                  onBlur={commitEdit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); commitEdit() }
                    if (e.key === 'Escape') { e.preventDefault(); setEditing(null) }
                  }}
                  maxLength={VALUE_MAX}
                  aria-label={`Rename ${v.text}`}
                  className="w-28 border-0 bg-transparent px-1 py-0.5 text-sm focus:outline-none focus:ring-0"
                />
                <button type="button" className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === option.values.length - 1} onMouseDown={(e) => e.preventDefault()} onClick={() => onChange(moveValue(draft, option.key, v.key, 1))} aria-label={`Move ${v.text} later`}>
                  <ChevronRightIcon className="h-3.5 w-3.5" />
                </button>
              </li>
            )
          }
          return (
            <li
              key={v.key}
              draggable
              onDragStart={(e) => { setDragKey(v.key); e.dataTransfer.effectAllowed = 'move' }}
              onDragEnd={() => setDragKey(null)}
              onDragOver={(e) => { if (dragKey) e.preventDefault() }}
              onDrop={(e) => {
                e.preventDefault()
                if (dragKey && dragKey !== v.key) onChange(placeValue(draft, option.key, dragKey, i))
                setDragKey(null)
              }}
              className={`group inline-flex items-center rounded-full border text-sm transition duration-150 motion-reduce:transition-none ${
                bad ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-slate-200 bg-white text-slate-800 hover:border-cyan-300'
              } ${dragKey === v.key ? 'opacity-40' : ''}`}
            >
              <button type="button" onClick={() => setEditing({ key: v.key, text: v.text })} className="cursor-text rounded-l-full py-1 pl-3 pr-1.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500" title="Rename or move it">
                {v.text.trim() || <span className="italic text-slate-400">No name</span>}
              </button>
              <button
                type="button"
                onClick={() => onChange(removeValue(draft, option.key, v.key))}
                disabled={Boolean(block)}
                aria-label={`Remove ${v.text}`}
                title={block ?? 'Remove'}
                className="mr-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            </li>
          )
        })}
        {!full && (
          <li className="min-w-[9rem] flex-1">
            <label htmlFor={`add-${option.key}`} className="sr-only">Add a choice to {name}</label>
            <input
              id={`add-${option.key}`}
              value={typed}
              onChange={(e) => { setTyped(e.target.value); if (note) setNote(null) }}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ',') && typed.trim()) { e.preventDefault(); addTyped(typed) }
                else if (e.key === 'Enter') e.preventDefault()
              }}
              onBlur={() => { if (typed.trim()) addTyped(typed) }}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text')
                if (/[,\n]/.test(text)) { e.preventDefault(); addTyped(`${typed}${text}`.replace(/\n/g, ',')) }
              }}
              maxLength={VALUE_MAX * 4}
              placeholder={option.values.length ? 'Add another, press Enter' : `Type a ${optionWord(option.name || 'choice')}, press Enter`}
              className="w-full rounded-full border border-dashed border-slate-300 bg-white px-3 py-1 text-sm placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-100"
            />
          </li>
        )}
      </ul>
      {note && <p className="mt-1.5 text-xs font-medium text-amber-700" role="status">{note}</p>}
      <FieldError message={problem ?? choicesProblem ?? valueProblem} />
      <div className="mt-2.5">
        <Fills draft={draft} option={option} onChange={onChange} label="Fill in:" />
      </div>
    </section>
  )
}

function CombinationGrid({ draft, onChange, problems, productPriceText, productStaffText = '', lowAt }: { draft: OptionsDraft; onChange: (d: OptionsDraft) => void; problems: OptionsProblems | null; productPriceText: string; productStaffText?: string; lowAt: number }) {
  const [filter, setFilter] = useState<ComboFilter | null>(null)
  const [everyPrice, setEveryPrice] = useState('')
  const [everyStock, setEveryStock] = useState('')
  const [bulkProblem, setBulkProblem] = useState<string | null>(null)

  const active = draft.options.filter((o) => o.values.length > 0)
  const first = active[0]
  // A filter whose value went away shows everything.
  const live = filter && draft.options.some((o) => o.key === filter.optionKey && o.values.some((v) => v.key === filter.valueKey)) ? filter : null
  const shown = filterCombos(draft, live)
  const groups = comboGroups(draft, shown)
  const hidden = draft.combos.filter((c) => c.hidden).length
  const showSold = draft.combos.some((c) => c.soldCount > 0)
  const productCents = parseDollars(productPriceText)
  const pricePlaceholder = isValidPrice(productCents) ? centsToInput(productCents) : ''
  const waiting = draft.options.filter((o) => o.values.length === 0)
  const staff = showsStaff(draft, productStaffText)
  const cols = staff
    ? showSold ? 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7rem_3rem_2.5rem]' : 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_7rem_2.5rem]'
    : showSold ? 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_3rem_2.5rem]' : 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_2.5rem]'
  // On a phone the boxes share a row: price, stock and hide; with the staff
  // column, the three boxes take the whole row and hide moves up beside the name.
  const phoneCols = staff ? 'grid-cols-3' : 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.5rem]'
  const nameSpan = staff ? 'order-1 col-span-2 sm:order-none' : 'col-span-3'
  const boxOrder = staff ? 'order-3 sm:order-none' : ''
  // "Set every price", or for what the filter shows "Set price for these 7".
  const setLabel = (what: 'price' | 'stock') => (live ? `Set ${what} for these ${shown.length}` : `Set every ${what}`)
  const allHidden = shown.length > 0 && shown.every((c) => c.hidden)

  if (!first) return null

  // An empty box sets nothing: it would wipe every own price or stock count.
  const setPrices = () => {
    if (!everyPrice.trim()) return
    if (priceFromText(everyPrice) === undefined) return setBulkProblem(PRICE_PROBLEM)
    setBulkProblem(null)
    onChange(updateCombos(draft, shown.map((c) => c.key), { priceText: everyPrice.trim() }))
    setEveryPrice('')
  }
  const setStocks = () => {
    if (!everyStock.trim()) return
    if (stockFromText(everyStock) === undefined) return setBulkProblem(STOCK_TEXT_PROBLEM)
    setBulkProblem(null)
    onChange(updateCombos(draft, shown.map((c) => c.key), { stockText: everyStock.trim() }))
    setEveryStock('')
  }
  // Grouped by the first option's values; a filtered list is one flat list, each row naming what the filter doesn't.
  const filteredAt = live ? active.findIndex((o) => o.key === live.optionKey) : -1
  const grouped = active.length > 1 && !live
  const sections: { key: string; title: string | null; combos: ComboDraft[] }[] = grouped
    ? groups.map((g) => ({ key: g.valueKey, title: g.title, combos: g.combos }))
    : [{ key: 'all', title: null, combos: shown }]
  const rowText = (c: ComboDraft) => {
    const vals = comboValues(draft, c)
    const keep = grouped ? vals.slice(1) : vals.filter((_, i) => i !== filteredAt)
    return keep.join(' / ') || vals.join(' / ')
  }
  const headerName = (grouped ? active.slice(1) : active.filter((_, i) => i !== filteredAt)).map((o) => o.name.trim() || 'Option').join(' / ') || first.name

  return (
    <section aria-labelledby="combos-title" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="combos-title" className="text-sm font-semibold text-slate-900">
            {draft.combos.length} combination{draft.combos.length === 1 ? '' : 's'}
            {hidden > 0 && <span className="font-normal text-slate-500"> · {hidden} hidden</span>}
          </h3>
          <p className="text-xs text-slate-500">Empty price{staff ? ' or staff price' : ''}: the product’s. Empty stock: not counted. Hide one you don’t sell.</p>
        </div>
        {draft.combos.length > FILTER_FROM && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>Show</span>
            <select
              value={live ? `${live.optionKey}:${live.valueKey}` : ''}
              onChange={(e) => {
                const [optionKey, valueKey] = e.target.value.split(':')
                setFilter(optionKey && valueKey ? { optionKey, valueKey } : null)
              }}
              className="rounded-xl border border-slate-200 bg-white py-1.5 pl-3 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="">All {draft.combos.length}</option>
              {active.map((o) => (
                <optgroup key={o.key} label={o.name.trim() || 'Option'}>
                  {o.values.map((v) => (
                    <option key={v.key} value={`${o.key}:${v.key}`}>{v.text.trim() || 'No name'} ({draft.combos.filter((c) => c.picks[o.key] === v.key).length})</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
      </div>

      {waiting.length > 0 && (
        <p className="rounded-lg bg-cyan-50/70 px-3 py-2 text-xs text-cyan-900">
          Add {waiting.map((o) => (o.name.trim() ? `${o.name.trim()}’s` : 'the new option’s')).join(' and ')} choices to make the combinations.
        </p>
      )}

      {shown.length > 1 && (
        <div className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); setPrices() }}>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
              <input value={everyPrice} onChange={(e) => setEveryPrice(e.target.value)} inputMode="decimal" placeholder={pricePlaceholder || '0.00'} aria-label={live ? `Price for these ${shown.length}` : 'Price for every combination'} className={`${inputClass} !w-28 bg-white pl-6 tabular-nums`} />
            </div>
            <button type="submit" disabled={!everyPrice.trim()} className="min-h-10 shrink-0 rounded-lg px-2.5 text-sm font-medium text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent">{setLabel('price')}</button>
          </form>
          <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); setStocks() }}>
            <input value={everyStock} onChange={(e) => setEveryStock(e.target.value)} inputMode="numeric" placeholder="Not counted" aria-label={live ? `Stock for these ${shown.length}` : 'Stock for every combination'} className={`${inputClass} !w-28 bg-white tabular-nums`} />
            <button type="submit" disabled={!everyStock.trim()} className="min-h-10 shrink-0 rounded-lg px-2.5 text-sm font-medium text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent">{setLabel('stock')}</button>
          </form>
          {live && (
            <button type="button" onClick={() => onChange(updateCombos(draft, shown.map((c) => c.key), { hidden: !allHidden }))} className="min-h-10 rounded-lg px-2.5 text-left text-sm font-medium text-slate-600 hover:bg-slate-100 sm:ml-auto">
              {allHidden ? `Show these ${shown.length}` : `Hide these ${shown.length}`}
            </button>
          )}
          {bulkProblem && <p role="alert" className="w-full text-xs font-medium text-rose-600">{bulkProblem}</p>}
        </div>
      )}

      <div className="rounded-xl border border-slate-200">
        {/* One header for every row, kept on screen; on a phone it names the two boxes. */}
        <div className={`sticky top-20 z-10 grid ${phoneCols} gap-x-2 rounded-t-xl border-b border-slate-200 bg-white/95 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 backdrop-blur sm:gap-3 ${cols}`}>
          <span className="hidden sm:block">{headerName}</span>
          <span>Own price</span>
          {staff && <span className="text-teal-700">Staff price</span>}
          <span>In stock</span>
          {showSold && <span className="hidden text-right sm:block">Sold</span>}
          <span className={staff ? 'hidden sm:block' : ''}><span className="sr-only">Hide</span></span>
        </div>
        {sections.map((g) => (
          <div key={g.key}>
            {g.title !== null && (
              <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                {first.name.trim() || 'Option'}: {g.title || 'No name'} <span className="font-normal text-slate-500">· {g.combos.length}</span>
              </p>
            )}
            <ul className="divide-y divide-slate-100">
              {g.combos.map((c) => {
                const cp = problems?.combos[c.key]
                const label = comboValues(draft, c).join(' / ')
                const text = rowText(c)
                return (
                  <li key={c.key} className={`grid ${phoneCols} items-start gap-x-2 gap-y-1 px-3 py-2 sm:gap-3 sm:py-1.5 ${cols} ${c.hidden ? 'bg-slate-50/70' : ''}`}>
                    <p className={`${nameSpan} text-sm font-medium sm:col-span-1 sm:pt-1.5 ${c.hidden ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                      {text}
                      {c.hidden && <span className="sr-only"> (hidden)</span>}
                    </p>
                    <div className={boxOrder}><PriceBox combo={c} draft={draft} onChange={onChange} placeholder={pricePlaceholder} problem={cp?.price} label={`Own price, ${label}`} dense /></div>
                    {staff && <div className={boxOrder}><StaffBox combo={c} draft={draft} onChange={onChange} placeholder={staffPlaceholder(productStaffText)} problem={cp?.staff} label={`Staff price, ${label}`} dense /></div>}
                    <div className={boxOrder}><StockBox combo={c} draft={draft} onChange={onChange} lowAt={lowAt} problem={cp?.stock} label={`In stock, ${label}`} dense /></div>
                    {showSold && <span className={`hidden pt-1.5 text-right text-sm tabular-nums text-slate-600 sm:block ${boxOrder}`}>{c.soldCount}</span>}
                    <span className={`flex justify-end pt-1 sm:pt-0.5 ${staff ? 'order-2 -mt-1 sm:order-none sm:mt-0' : ''}`}><HideButton combo={c} name={label} draft={draft} onChange={onChange} /></span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      {draft.combos.length >= MAX_COMBINATIONS && <p className="text-xs text-slate-500">That’s {MAX_COMBINATIONS} combinations, the most a product can have.</p>}
    </section>
  )
}

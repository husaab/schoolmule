'use client'

// The product editor's "Sizes and stock": one size, or a list of sizes (from
// a preset or one by one), each with a name, its own price when it differs,
// how many are in stock (empty: not counted), hidden or not, and its place.
// Everything here edits the draft; the editor's Save sends it.

import React, { useRef } from 'react'
import { EyeIcon, EyeSlashIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { inputClass } from '@/components/shared/modalKit'
import { centsToInput, parseDollars } from '@/lib/paymentField'
import {
  MAX_SIZES,
  isValidPrice,
  LOW_STOCK_MAX,
  SIZE_LABEL_MAX,
  SIZE_PRESETS,
  addPresetSizes,
  addSize,
  moveSize,
  presetAdded,
  removeSize,
  sizeRemoveBlock,
  stockToneAt,
  switchToOneSize,
  switchToSizes,
  updateSize,
  type SizesDraft,
  type SizesProblems,
} from '@/lib/shop'
import { ErrorBanner, FieldError, MoveButtons, invalidClass } from './shopUi'

interface Props {
  draft: SizesDraft
  onChange: (next: SizesDraft) => void
  /** Shown once a save has been tried. */
  problems: SizesProblems | null
  /** The server refused the sizes. */
  serverError: string | null
  /** The product's price as typed, shown where a size has no price of its own. */
  productPriceText: string
  /** While the sizes are being saved. */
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

export default function ProductSizes({ draft, onChange, problems, serverError, productPriceText, disabled, lowAt = LOW_STOCK_MAX }: Props) {
  // A size just added gets the cursor once its box exists.
  const focusNext = useRef<string | null>(null)
  const focusLast = (next: SizesDraft) => {
    focusNext.current = next.rows[next.rows.length - 1]?.key ?? null
    onChange(next)
  }
  const focusFirstBlank = (next: SizesDraft) => {
    focusNext.current = next.rows.find((r) => r.label.trim() === '')?.key ?? null
    onChange(next)
  }

  const showSold = draft.rows.some((r) => r.soldCount > 0)
  // The product's price, when it is one, is what a size without its own costs.
  const productCents = parseDollars(productPriceText)
  const pricePlaceholder = isValidPrice(productCents) ? centsToInput(productCents) : ''
  const full = draft.rows.length >= MAX_SIZES
  const one = draft.rows[0]

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <legend className="sr-only">Sizes and stock</legend>
      <div role="radiogroup" aria-label="Does it come in sizes?" className="flex flex-col gap-2 sm:flex-row sm:gap-6">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="radio"
            name="has-sizes"
            checked={!draft.hasSizes}
            onChange={() => onChange(switchToOneSize(draft))}
            className="h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          <span>One size <span className="text-slate-400">· an agenda, a tie</span></span>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="radio"
            name="has-sizes"
            checked={draft.hasSizes}
            onChange={() => focusFirstBlank(switchToSizes(draft))}
            className="h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500"
          />
          <span className="font-medium">It comes in sizes</span>
        </label>
      </div>

      {!draft.hasSizes && one ? (
        <div>
          <label htmlFor="one-size-stock" className="mb-1.5 block text-sm font-medium text-slate-700">In stock</label>
          <input
            id="one-size-stock"
            value={one.stockText}
            onChange={(e) => onChange(updateSize(draft, one.key, { stockText: e.target.value }))}
            inputMode="numeric"
            placeholder="Not counted"
            aria-invalid={Boolean(problems?.rows[one.key]?.stock)}
            className={`${inputClass} !w-40 tabular-nums ${stockBox(one.stockText, lowAt)} ${invalidClass(Boolean(problems?.rows[one.key]?.stock))}`}
          />
          <FieldError message={problems?.rows[one.key]?.stock} />
          <p className="mt-1 text-xs text-slate-500">Leave it empty for something that’s always available. A number counts down as it sells.</p>
          {draft.setAside && draft.setAside.length > 1 && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Saving removes the other {draft.setAside.length - 1} {draft.setAside.length - 1 === 1 ? 'size' : 'sizes'}. Choose “It comes in sizes” again to keep them.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Fill in a common run:</span>
            {SIZE_PRESETS.map((preset) => {
              const added = presetAdded(draft, preset)
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => focusFirstBlank(addPresetSizes(draft, preset))}
                  disabled={added || full}
                  title={added ? 'Already in the list' : `Adds ${preset.sizes.join(', ')}`}
                  className={`${chipButton} border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-100`}
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  {preset.label}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => focusLast(addSize(draft))}
              disabled={full}
              className={`${chipButton} border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Add a size
            </button>
          </div>

          <div>
            <div className={`hidden gap-3 border-b border-slate-100 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 sm:grid ${showSold ? 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_3rem_auto]' : 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_auto]'}`}>
              <span>Size<span className="ml-0.5 text-rose-500">*</span></span>
              <span>Own price</span>
              <span>In stock</span>
              {showSold && <span className="text-right">Sold</span>}
              <span className="w-[8.5rem]"><span className="sr-only">Hide, order and remove</span></span>
            </div>
            <ul className="divide-y divide-slate-100">
              {draft.rows.map((r, i) => {
                const rp = problems?.rows[r.key]
                const name = r.label.trim() || `size ${i + 1}`
                const block = sizeRemoveBlock(draft, r)
                return (
                  <li
                    key={r.key}
                    className={`grid grid-cols-2 gap-x-3 gap-y-2 py-3 sm:items-start ${showSold ? 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_3rem_auto]' : 'sm:grid-cols-[minmax(0,1fr)_7.5rem_7rem_auto]'}`}
                  >
                    <div className="col-span-2 sm:col-span-1">
                      <label htmlFor={`size-${r.key}-label`} className="sr-only">Size {i + 1} name</label>
                      <input
                        id={`size-${r.key}-label`}
                        ref={(el) => {
                          if (el && focusNext.current === r.key) {
                            focusNext.current = null
                            el.focus()
                          }
                        }}
                        value={r.label}
                        onChange={(e) => onChange(updateSize(draft, r.key, { label: e.target.value }))}
                        maxLength={SIZE_LABEL_MAX}
                        placeholder="Size name"
                        aria-invalid={Boolean(rp?.label)}
                        className={`${inputClass} ${r.hidden ? 'text-slate-400 line-through' : ''} ${invalidClass(Boolean(rp?.label))}`}
                      />
                      <FieldError message={rp?.label} />
                      {r.hidden && <p className="mt-1 text-xs text-slate-500">Hidden from families.</p>}
                    </div>
                    <div>
                      <label htmlFor={`size-${r.key}-price`} className="mb-1 block text-xs font-medium text-slate-500 sm:sr-only">Own price</label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
                        <input
                          id={`size-${r.key}-price`}
                          value={r.priceText}
                          onChange={(e) => onChange(updateSize(draft, r.key, { priceText: e.target.value }))}
                          inputMode="decimal"
                          placeholder={pricePlaceholder}
                          aria-invalid={Boolean(rp?.price)}
                          className={`${inputClass} pl-6 tabular-nums ${invalidClass(Boolean(rp?.price))}`}
                        />
                      </div>
                      <FieldError message={rp?.price} />
                    </div>
                    <div>
                      <label htmlFor={`size-${r.key}-stock`} className="mb-1 block text-xs font-medium text-slate-500 sm:sr-only">In stock</label>
                      <input
                        id={`size-${r.key}-stock`}
                        value={r.stockText}
                        onChange={(e) => onChange(updateSize(draft, r.key, { stockText: e.target.value }))}
                        inputMode="numeric"
                        placeholder="Not counted"
                        aria-invalid={Boolean(rp?.stock)}
                        className={`${inputClass} tabular-nums ${stockBox(r.stockText, lowAt)} ${invalidClass(Boolean(rp?.stock))}`}
                      />
                      <FieldError message={rp?.stock} />
                    </div>
                    {showSold && <div className="hidden pt-2.5 text-right text-sm tabular-nums text-slate-600 sm:block">{r.soldCount}</div>}
                    <div className="col-span-2 flex items-center justify-end gap-0.5 sm:col-span-1 sm:pt-1">
                      <button
                        type="button"
                        onClick={() => onChange(updateSize(draft, r.key, { hidden: !r.hidden }))}
                        aria-pressed={r.hidden}
                        aria-label={r.hidden ? `Show ${name}` : `Hide ${name}`}
                        title={r.hidden ? 'Show it to families' : 'Hide it from families'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                      >
                        {r.hidden ? <EyeSlashIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                      </button>
                      <MoveButtons name={name} onMove={(d) => onChange(moveSize(draft, r.key, d))} canUp={i > 0} canDown={i < draft.rows.length - 1} />
                      <button
                        type="button"
                        onClick={() => onChange(removeSize(draft, r.key))}
                        disabled={Boolean(block)}
                        aria-label={`Remove ${name}`}
                        title={block ?? 'Remove this size'}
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
          <p className="text-xs text-slate-500">
            Leave “In stock” empty for a size that’s always available, and “Own price” empty to use the product’s price. A size that has been ordered can be hidden, not removed.
            {full && ' That’s 40 sizes, the most a product can have.'}
          </p>
        </>
      )}
      <ErrorBanner message={serverError} />
    </fieldset>
  )
}

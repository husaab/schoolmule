'use client'

// The product editor's "Who can buy it" (slice 6), in its first section:
// who can order (the shop's setting, or signed-in families only), "Only for
// certain grades" with the school's grades as chips, and "Limit how many"
// (a number, per student or per family). The line under it says what
// families will see, and that a limited product needs them to sign in.
// Slice 8: "No discounts on this", with the line saying what it skips.
// It edits the details draft; the editor's Save sends it.

import React from 'react'
import { UserGroupIcon } from '@heroicons/react/24/outline'
import { inputClass, selectClass } from '@/components/shared/modalKit'
import { toggleGrade, whoCanBuyNote, type DetailsDraft, type DetailsField } from '@/lib/shop'
import { LIMIT_PER_CHOICES, gradeWord, orderedGrades, sameGrade } from '@/lib/shopLimits'
import type { ProductWhoCanOrder, ShopWhoCanOrder } from '@/services/types/shop'
import { FieldError, invalidClass } from './shopUi'

interface Props {
  details: DetailsDraft
  edit: <K extends DetailsField>(field: K, value: DetailsDraft[K]) => void
  whoChoices: { value: ProductWhoCanOrder; label: string }[]
  /** The school's grades in order; null when they didn't load (or an older server). */
  schoolGrades: string[] | null
  shopSetting: ShopWhoCanOrder | null
  fieldError: (f: DetailsField) => string | null
}

const tick = 'mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500'

export default function WhoCanBuy({ details, edit, whoChoices, schoolGrades, shopSetting, fieldError }: Props) {
  // The school's grades, and any the product has that the list doesn't (so they can be taken off).
  const offered = orderedGrades([...(schoolGrades ?? []), ...details.grades])
  const gradesError = fieldError('grades')
  const limitError = fieldError('limitQtyText')
  const limited = details.gradesOn || details.limitOn

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4" role="group" aria-labelledby="who-can-buy">
      <h3 id="who-can-buy" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <UserGroupIcon className="h-4 w-4 text-teal-600" aria-hidden="true" />
        Who can buy it
      </h3>

      <div className="sm:max-w-sm">
        <label htmlFor="product-who" className="mb-1.5 block text-sm font-medium text-slate-700">Who can order</label>
        <select
          id="product-who"
          value={details.whoCanOrder}
          onChange={(e) => edit('whoCanOrder', e.target.value as DetailsDraft['whoCanOrder'])}
          className={`${selectClass} bg-white`}
        >
          {whoChoices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <FieldError message={fieldError('whoCanOrder')} />
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2.5 text-sm text-slate-700">
          <input type="checkbox" checked={details.gradesOn} onChange={(e) => edit('gradesOn', e.target.checked)} className={tick} />
          <span className="font-medium">Only for certain grades</span>
        </label>
        {details.gradesOn && (
          <div className="pl-6">
            {offered.length === 0 ? (
              <p className="text-xs text-slate-500">Your school’s grades didn’t load. Reload the page to choose them.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Grades it is for" aria-describedby={gradesError ? 'product-grades-error' : undefined}>
                {offered.map((g) => {
                  const on = details.grades.some((x) => sameGrade(x, g))
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={on}
                      onClick={() => edit('grades', toggleGrade(details.grades, g))}
                      className={`min-h-9 rounded-full border px-3 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none ${
                        on ? 'border-cyan-500 bg-cyan-50 text-cyan-800 shadow-[inset_0_0_0_1px_#06b6d4]' : gradesError ? 'border-rose-300 bg-white text-slate-700' : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-300'
                      }`}
                    >
                      {gradeWord(g)}
                    </button>
                  )
                })}
              </div>
            )}
            {schoolGrades === null && offered.length > 0 && <p className="mt-1 text-xs text-slate-500">Your school’s grades didn’t load, so only this product’s show.</p>}
            <FieldError id="product-grades-error" message={gradesError} />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2.5 text-sm text-slate-700">
          <input type="checkbox" checked={details.limitOn} onChange={(e) => edit('limitOn', e.target.checked)} className={tick} />
          <span className="font-medium">Limit how many</span>
        </label>
        {details.limitOn && (
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <span className="text-sm text-slate-600">At most</span>
            <label htmlFor="product-limit" className="sr-only">How many at most</label>
            <input
              id="product-limit"
              value={details.limitQtyText}
              onChange={(e) => edit('limitQtyText', e.target.value)}
              inputMode="numeric"
              aria-invalid={Boolean(limitError)}
              className={`${inputClass} !w-20 bg-white tabular-nums ${invalidClass(Boolean(limitError))}`}
            />
            <div className="inline-flex overflow-hidden rounded-xl border border-slate-200 bg-white" role="radiogroup" aria-label="Per student or per family">
              {LIMIT_PER_CHOICES.map((c) => (
                <label
                  key={c.value}
                  className={`flex min-h-10 cursor-pointer items-center px-3 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none ${
                    details.limitPer === c.value ? 'bg-cyan-50 text-cyan-800 shadow-[inset_0_0_0_1px_#06b6d4]' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input type="radio" name="limit-per" className="sr-only" checked={details.limitPer === c.value} onChange={() => edit('limitPer', c.value)} />
                  {c.label}
                </label>
              ))}
            </div>
            <div className="w-full"><FieldError message={limitError} /></div>
          </div>
        )}
      </div>

      <p className={`rounded-lg px-3 py-2 text-xs ${limited ? 'bg-amber-50 text-amber-900' : 'bg-white text-slate-600'}`}>{whoCanBuyNote(details, shopSetting)}</p>

      <div className="space-y-1 border-t border-slate-200 pt-3">
        <label className="flex items-start gap-2.5 text-sm text-slate-700">
          <input type="checkbox" checked={details.discountable === false} onChange={(e) => edit('discountable', !e.target.checked)} className={tick} />
          <span className="font-medium">No discounts on this</span>
        </label>
        <p className={`pl-6 text-xs ${details.discountable === false ? 'font-medium text-teal-800' : 'text-slate-500'}`}>
          {details.discountable === false
            ? 'The sibling price and discount codes skip it. A staff price still applies.'
            : 'Tick it so the sibling price and discount codes skip it. A staff price still applies.'}
        </p>
        <FieldError message={fieldError('discountable')} />
      </div>
    </div>
  )
}

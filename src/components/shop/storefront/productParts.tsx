'use client'

// Pieces a product's page and a bundle's page share (slice 7 moved them here
// from the product page): the way back to the shop, a row of choices for one
// option (the same chips, greyed and off the same way, whether it is a
// product's size or a bundle's item's), and how the family gets an order.
// Slice 8: what a staff viewer sees on something that needs a child.

import React from 'react'
import Link from 'next/link'
import { ArrowLeftIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { colourSwatch } from '@/lib/shopOptions'
import { shopHref } from '@/lib/shopCart'
import { FAMILIES_ONLY, familiesNote } from '@/lib/shopDiscounts'
import type { PublicShop, PublicShopViewer } from '@/services/types/shop'

export function BackLink({ slug }: { slug: string }) {
  return (
    <Link href={shopHref(slug)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-slate-600 transition-colors hover:text-cyan-700 sm:min-h-0">
      <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
      Back to the shop
    </Link>
  )
}

/**
 * One option's row of choices. Chosen: cyan. Open: plain. One that can only
 * be ordered with other choices: greyed but tappable (the choices in the way
 * are cleared). One that can't be ordered at all: greyed and off, struck
 * through when sold out. `id` is the row's place on the page (a hint
 * scrolls to it); `label` names it for screen readers when the name alone
 * doesn't ("Polo shirt, Size").
 */
export function OptionRow({ id, name, label, values, chosen, colours, state, onPick, small = false }: {
  id: string
  name: string
  label?: string
  values: string[]
  chosen: string | null
  colours: boolean
  state: (value: string) => { open: boolean; reachable: boolean; soldOut: boolean }
  onPick: (value: string) => void
  /** A bundle's item: a little smaller, under the item's name. */
  small?: boolean
}) {
  return (
    <fieldset id={id} className={small ? 'space-y-1.5' : 'space-y-2'}>
      <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {name}
        {chosen && <span className="ml-1.5 font-medium normal-case tracking-normal text-slate-800">· {chosen}</span>}
      </legend>
      <div className={`flex flex-wrap ${small ? 'gap-1.5' : 'gap-2'}`} role="radiogroup" aria-label={label ?? name}>
        {values.map((value) => {
          const on = value === chosen
          const st = state(value)
          const off = !st.reachable
          const dim = !on && !st.open
          const swatch = colours ? colourSwatch(value) : null
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-disabled={off || undefined}
              disabled={off}
              onClick={() => onPick(value)}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${small ? 'min-w-12 px-3 sm:min-h-10' : 'min-w-14 px-3.5'} ${
                on
                  ? 'border-cyan-600 bg-cyan-50 text-cyan-800 shadow-[inset_0_0_0_1px_#0891b2]'
                  : off
                    ? `cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 ${st.soldOut ? 'line-through' : ''}`
                    : dim
                      ? `border-dashed border-slate-300 bg-white text-slate-400 hover:border-cyan-300 hover:text-slate-600 ${st.soldOut ? 'line-through' : ''}`
                      : 'border-slate-300 bg-white text-slate-800 hover:border-cyan-300'
              }`}
            >
              {swatch && <span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded-full ring-1 ring-inset ring-slate-300 ${dim || off ? 'opacity-40' : ''}`} style={{ backgroundColor: swatch }} />}
              {value}
              {st.soldOut && !on ? <span className="sr-only"> (sold out)</span> : dim ? <span className="sr-only"> (not with your other choices)</span> : null}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function GetIt({ shop }: { shop: PublicShop }) {
  const { pickup, sendHome } = shop.fulfilment
  const text = pickup && sendHome ? 'Pick it up at the office, or have it sent home with your child.' : pickup ? 'Pick it up at the office.' : sendHome ? 'Sent home with your child.' : null
  if (!text) return null
  return <p className="border-t border-slate-100 pt-4 text-sm text-slate-500">{text}</p>
}

/**
 * A staff viewer in the staff view, and a product that needs a child
 * (families-only, for certain grades, or limited): "Switch to your parent
 * view to order this." when they hold one, else "For families".
 */
export function FamiliesOnly({ viewer }: { viewer: Pick<PublicShopViewer, 'canSwitchToParent'> }) {
  const note = familiesNote(viewer)
  return (
    <p className="flex items-start gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">
      <UserGroupIcon className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
      <span>
        <span className="block font-medium text-slate-900">{note}</span>
        {note === FAMILIES_ONLY && <span className="block text-slate-500">Families order it for their own children.</span>}
      </span>
    </p>
  )
}

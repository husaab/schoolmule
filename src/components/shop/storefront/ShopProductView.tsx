'use client'

// One product (/<school>/shop/<productId>, mockup 2): its photos, name and
// price (which follows the choice), whether tax is added or included, who can
// buy it and how many ("For Grades 1 to 3 · 1 per student"), the
// description, a row of choices per option (slice 6: a choice that leads to
// nothing that can be ordered is greyed, "Sold out" when that is why; a
// photo tied to a value shows when it is chosen), how many, and Add to cart,
// then "View cart". Choosing is instant: everything it needs is already on
// the page. On a phone the quantity and Add to cart stay at the bottom.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import { ArrowLeftIcon, CalendarDaysIcon, CheckCircleIcon, ClockIcon, LockClosedIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { chooseLabel, normalizeOptions, optionWord } from '@/lib/shop'
import { childrenFor, gradePhrase, isLimited, shownLimitLine } from '@/lib/shopLimits'
import {
  choiceState,
  chosenVariant,
  colourSwatch,
  compatibleVariants,
  firstUnchosen,
  optionKind,
  photoForValue,
  pickChoice,
  startingChoices,
  type Choices,
} from '@/lib/shopOptions'
import {
  addItem,
  canOrderVariant,
  cartIsFull,
  fromPriceLabel,
  isSoldOutVariant,
  orderByLabel,
  quantityOf,
  roomFor,
  shopHref,
  signInHref,
  stockNote,
  taxNoteLabel,
  CART_MAX_LINES,
} from '@/lib/shopCart'
import type { PublicProduct, PublicShop } from '@/services/types/shop'
import { useShop } from './ShopShell'
import { Notice, PhoneActionBar, Placeholder, ProductPhoto, QuantityStepper, card, primaryButton, secondaryButton, textLink } from './storefrontUi'

export default function ShopProductView() {
  const { shop } = useShop()
  const { productId } = useParams<{ productId: string }>()
  if (!shop) return <ProductSkeleton />
  const product = shop.products.find((p) => p.productId === productId)
  if (!product) return <NotInShop slug={shop.schoolSlug} />
  // A fresh page for each product: its own choices, quantity and photo.
  return <ProductDetail key={product.productId} shop={shop} product={product} />
}

function BackLink({ slug }: { slug: string }) {
  return (
    <Link href={shopHref(slug)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-slate-600 transition-colors hover:text-cyan-700 sm:min-h-0">
      <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
      Back to the shop
    </Link>
  )
}

/** The photo to show for some choices: the first tied to one of them, else the cover. */
const photoForChoices = (images: PublicProduct['images'], choices: Choices): number => {
  for (let i = choices.length - 1; i >= 0; i--) {
    const value = choices[i]
    if (value === null) continue
    const at = photoForValue(images, i, value)
    if (at >= 0) return at
  }
  return 0
}

function ProductDetail({ shop, product }: { shop: PublicShop; product: PublicProduct }) {
  const { slug, cart, setCart, canShop } = useShop()
  const pathname = usePathname()
  const { options, variants } = normalizeOptions(product)
  const images = product.images
  const [choices, setChoices] = useState<Choices>(() => startingChoices(options, variants, canOrderVariant))
  const [photo, setPhoto] = useState(() => photoForChoices(images, choices))
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState<{ count: number; label: string } | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  // The photos tied to a choice are fetched now, so choosing shows one at once.
  useEffect(() => {
    for (const img of images) {
      if (img.optionValue == null) continue
      const pre = new window.Image()
      pre.src = img.url
    }
  }, [images])

  const variant = options.length === 0 ? variants[0] ?? null : chosenVariant(variants, choices)
  const category = shop.categories.find((c) => c.categoryId === product.categoryId)?.name
  const taxNote = taxNoteLabel(product.tax, shop.taxMode)
  const shown = images[photo] ?? images[0]
  const room = variant ? roomFor(variant, cart) : 0
  const max = Math.max(1, room)
  const count = Math.min(qty, max)
  const full = variant ? cartIsFull(cart, variant.variantId) : false
  const blocked = product.blocked
  const canAdd = canShop && !blocked
  const limitText = shownLimitLine(product)
  const kids = shop.viewer.signedIn ? shop.viewer.children : []
  const noChildFits = shop.viewer.signedIn && kids.length > 0 && (product.grades?.length ?? 0) > 0 && childrenFor(kids, product.grades).length === 0
  const next = firstUnchosen(choices)

  const pick = (index: number, value: string) => {
    const chosen = pickChoice(variants, choices, index, value, canOrderVariant)
    setChoices(chosen)
    setQty(1)
    setHint(null)
    setAdded(null)
    const tied = photoForValue(images, index, value)
    if (tied >= 0) setPhoto(tied)
  }

  const add = () => {
    if (!variant) {
      const at = next >= 0 ? next : 0
      setHint(`${chooseLabel(options[at]?.name ?? 'Size')} first.`)
      document.getElementById(`option-${at}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    if (room < 1 || full) return
    setCart(addItem(cart, variant.variantId, count, variant.maxQuantity))
    setAdded({ count, label: options.length > 0 ? variant.label : product.name })
    setQty(1)
    setHint(null)
  }

  // The price follows the choices: the combination's, or the range of those still possible.
  const possible = compatibleVariants(variants, choices)
  const price = variant
    ? formatCents(variant.priceCents)
    : possible.length > 0
      ? fromPriceLabel({ minCents: Math.min(...possible.map((v) => v.priceCents)), maxCents: Math.max(...possible.map((v) => v.priceCents)) })
      : fromPriceLabel(product.priceRange)
  const lineTotal = variant ? formatCents(variant.priceCents * count) : null
  const where = options.length === 1 ? ` in this ${optionWord(options[0].name)}` : options.length > 1 ? ' of this one' : ''

  // What the family can do here: one main action (none when it can't be ordered).
  const action = (() => {
    if (!canShop || blocked === 'closed' || blocked === 'sold_out') return null
    if (blocked === 'sign_in') {
      return (
        <div className="space-y-2">
          <Link href={signInHref(pathname || shopHref(slug))} className={`${primaryButton} w-full`}>
            <LockClosedIcon className="h-4 w-4" aria-hidden="true" />Sign in to order
          </Link>
          <p className="text-center text-xs text-slate-500 lg:text-left">
            {isLimited(product) ? 'Only families signed in to SchoolMule can order this, for their own children.' : 'Only families signed in to SchoolMule can order this.'}
          </p>
        </div>
      )
    }
    const atLimit = variant && room < 1
    const label = variant ? `Add to cart · ${lineTotal}` : next >= 0 ? chooseLabel(options[next].name) : options.length > 0 ? 'Not available' : 'Add to cart'
    return (
      <div className="flex items-center gap-3">
        <QuantityStepper value={count} max={max} onChange={(n) => { setQty(n); setAdded(null) }} name={variant ? `${product.name}, ${variant.label}` : product.name} disabled={!variant || Boolean(atLimit) || full} />
        <button type="button" onClick={add} disabled={Boolean(atLimit) || full || (!variant && next < 0)} className={`${primaryButton} flex-1`}>
          {label}
        </button>
      </div>
    )
  })()

  // Just added: the row above says so and links to the cart already.
  const atLimitNote = added
    ? null
    : variant && canAdd && room < 1
      ? `Your cart has ${quantityOf(cart, variant.variantId)}, the most you can order${where}.`
      : full && canAdd
        ? `Your cart has ${CART_MAX_LINES} different items, the most one order can have.`
        : null

  const addedRow = added && (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 transition duration-200 starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none">
      <span className="flex items-center gap-1.5 font-medium">
        <CheckCircleIcon className="h-5 w-5 text-emerald-500" aria-hidden="true" />
        {added.count > 1 ? `${added.count} added to your cart` : 'Added to your cart'}
      </span>
      <Link href={shopHref(slug, 'cart')} className={`${secondaryButton} !py-1.5 sm:!min-h-9`}>View cart</Link>
    </div>
  )

  // Nothing to do here, just a fact: in the page, not in the bar at the bottom.
  const unavailable =
    canShop && (blocked === 'closed' || blocked === 'sold_out') ? (
      <p className="rounded-xl bg-slate-100 px-4 py-3 text-center text-sm font-medium text-slate-600 lg:text-left">
        {blocked === 'closed' ? 'Ordering has closed for this.' : 'Sold out.'}
      </p>
    ) : null

  const note = variant && stockNote(variant)

  return (
    <div className={`space-y-5 ${action ? 'pb-28 lg:pb-0' : ''}`}>
      <BackLink slug={slug} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        {/* Photos */}
        <div className="space-y-3">
          <div className="aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <ProductPhoto key={shown?.url ?? 'none'} src={shown?.url} alt={shown?.alt ?? (images.length ? product.name : '')} className="transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none" />
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
              {images.map((img, i) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setPhoto(i)}
                  aria-label={`Photo ${i + 1} of ${images.length}${img.alt ? `: ${img.alt}` : img.optionValue ? `: ${img.optionValue}` : ''}`}
                  aria-pressed={i === photo}
                  className={`aspect-square overflow-hidden rounded-xl border-2 bg-white transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${i === photo ? 'border-cyan-500' : 'border-transparent opacity-80 hover:opacity-100'}`}
                >
                  <ProductPhoto src={img.thumbUrl} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="space-y-5">
          <div>
            {category && <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{category}</p>}
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{product.name}</h1>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-bold tabular-nums text-slate-900">{price}</span>
              {taxNote && <span className="text-sm text-slate-500">{taxNote}</span>}
            </p>
            {limitText && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-sm font-medium text-teal-800 ring-1 ring-inset ring-teal-200">
                <UserGroupIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {limitText}
              </p>
            )}
          </div>

          {product.description && <p className="whitespace-pre-line text-slate-700">{product.description}</p>}

          {options.map((o, i) => (
            <OptionRow
              key={`${o.name}-${i}`}
              index={i}
              name={o.name}
              values={o.values}
              chosen={choices[i] ?? null}
              colours={optionKind(o.name) === 'colour'}
              state={(value) => choiceState(variants, choices, i, value, canOrderVariant, isSoldOutVariant)}
              onPick={(value) => pick(i, value)}
            />
          ))}
          {(options.length > 0 || note) && (
            <p className="-mt-2 min-h-5 text-sm" aria-live="polite">
              {note ? (
                <span className="font-medium text-amber-700">{note}{options.length > 0 && variant ? ` in ${variant.label}` : ''}</span>
              ) : hint ? (
                <span className="font-medium text-rose-600">{hint}</span>
              ) : null}
            </p>
          )}
          {noChildFits && product.grades && (
            <Notice tone="warn">This is for {gradePhrase(product.grades)}, and none of your children are in {product.grades.length === 1 ? 'it' : 'those grades'}.</Notice>
          )}

          {/* The main action: inline on a big screen, at the bottom of a phone's. */}
          {action && <div className="hidden space-y-3 lg:block">{action}{addedRow}</div>}
          {unavailable}
          {atLimitNote && <p className="text-sm text-slate-500">{atLimitNote} <Link href={shopHref(slug, 'cart')} className={textLink}>View cart</Link></p>}
          {!canShop && shop.open && <Notice tone="warn">The shop can’t take orders right now. Please check back soon.</Notice>}

          {(product.availabilityNote || product.orderBy) && (
            <ul className="space-y-1.5 text-sm text-slate-600">
              {product.orderBy && blocked !== 'closed' && (
                <li className="flex items-center gap-2"><CalendarDaysIcon className="h-4 w-4 text-amber-600" aria-hidden="true" />{orderByLabel(product.orderBy)}</li>
              )}
              {product.availabilityNote && (
                <li className="flex items-center gap-2"><ClockIcon className="h-4 w-4 text-teal-600" aria-hidden="true" />{product.availabilityNote}</li>
              )}
            </ul>
          )}
          <GetIt shop={shop} />
        </div>
      </div>

      {action && (
        <PhoneActionBar>
          <div className="mx-auto max-w-xl space-y-2">
            {addedRow}
            {action}
          </div>
        </PhoneActionBar>
      )}
    </div>
  )
}

/**
 * One option's row of choices. Chosen: cyan. Open: plain. One that can only
 * be ordered with other choices: greyed but tappable (the choices in the way
 * are cleared). One that can't be ordered at all: greyed and off, struck
 * through when sold out.
 */
function OptionRow({ index, name, values, chosen, colours, state, onPick }: {
  index: number
  name: string
  values: string[]
  chosen: string | null
  colours: boolean
  state: (value: string) => { open: boolean; reachable: boolean; soldOut: boolean }
  onPick: (value: string) => void
}) {
  return (
    <fieldset id={`option-${index}`} className="space-y-2">
      <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {name}
        {chosen && <span className="ml-1.5 font-medium normal-case tracking-normal text-slate-800">· {chosen}</span>}
      </legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={name}>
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
              className={`inline-flex min-h-11 min-w-14 items-center justify-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${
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

function GetIt({ shop }: { shop: PublicShop }) {
  const { pickup, sendHome } = shop.fulfilment
  const text = pickup && sendHome ? 'Pick it up at the office, or have it sent home with your child.' : pickup ? 'Pick it up at the office.' : sendHome ? 'Sent home with your child.' : null
  if (!text) return null
  return <p className="border-t border-slate-100 pt-4 text-sm text-slate-500">{text}</p>
}

function NotInShop({ slug }: { slug: string }) {
  return (
    <div className="space-y-5">
      <BackLink slug={slug} />
      <div className={`${card} mx-auto max-w-xl p-8 text-center`}>
        <h1 className="text-lg font-bold text-slate-900">This item is no longer in the shop.</h1>
        <p className="mt-1 text-sm text-slate-500">It may have sold out for good or been taken off sale.</p>
        <Link href={shopHref(slug)} className={`${primaryButton} mt-5`}>See what’s in the shop</Link>
      </div>
    </div>
  )
}

function ProductSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <Placeholder className="h-5 w-36" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-10">
        <Placeholder className="aspect-square w-full rounded-2xl" />
        <div className="space-y-4">
          <Placeholder className="h-3 w-24" />
          <Placeholder className="h-8 w-3/4" />
          <Placeholder className="h-7 w-28" />
          <Placeholder className="h-4 w-full" />
          <Placeholder className="h-4 w-5/6" />
          <div className="flex gap-2">{['a', 'b', 'c', 'd'].map((k) => <Placeholder key={k} className="h-11 w-16 rounded-xl" />)}</div>
          <Placeholder className="h-11 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

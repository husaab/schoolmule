'use client'

// A bundle's page (/<school>/shop/<productId>, slice 7): one thing to buy.
// Its photo (or its items' photos when it has none of its own), its name,
// the price and the saving first; then "What's in it", a short list where
// only the items that need a choice ask for one, with the same choice chips
// as a product's page (greyed and off the same way, "Sold out" struck
// through); then one Add to cart, which reads "Choose a size for Polo shirt"
// until every item is chosen. Choosing is instant: everything it needs is on
// the page. On a phone the quantity and the button stay at the bottom.
//
// From the cart's "Choose again" (?change=<line>), the page starts on that
// line's choices and its button puts the new ones on that line instead.
// Slice 8: a staff viewer sees the bundle's staff price, the ordinary one
// crossed out ("Save $X" is still from ordinary prices).

import React, { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { CalendarDaysIcon, CheckCircleIcon, CheckIcon, ClockIcon, GiftIcon, LockClosedIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { childrenFor, gradePhrase, isLimited, shownLimitLine } from '@/lib/shopLimits'
import { choiceState, optionKind, pickChoice } from '@/lib/shopOptions'
import {
  bundleChoices,
  bundleRoom,
  canChooseItemVariant,
  chooseItemLabel,
  chosenItemVariant,
  isSoldOutItemVariant,
  itemCountLabel,
  itemStockNote,
  itemThumbs,
  itemsToChoose,
  needsChoice,
  savingLabel,
  startingPicks,
  type ItemPicks,
} from '@/lib/shopBundles'
import {
  CART_MAX_LINES,
  addItem,
  cartIsFull,
  changeChoices,
  itemKey,
  orderByLabel,
  shopHref,
  signInHref,
  taxNoteLabel,
} from '@/lib/shopCart'
import { paidUnitPrice, priceShown } from '@/lib/shopDiscounts'
import type { PublicBundleItem, PublicProduct, PublicShop } from '@/services/types/shop'
import { BackLink, FamiliesOnly, GetIt, OptionRow } from './productParts'
import { PriceTag } from './discountParts'
import { useShop } from './ShopShell'
import { ItemsCollage, Notice, PhoneActionBar, ProductPhoto, QuantityStepper, card, primaryButton, secondaryButton, textLink } from './storefrontUi'

export default function BundleDetail({ shop, product }: { shop: PublicShop; product: PublicProduct }) {
  const { slug, cart, setCart, canShop } = useShop()
  const pathname = usePathname()
  const router = useRouter()
  const search = useSearchParams()
  const items = product.items ?? []
  const own = product.variants[0] ?? null

  // Back from the cart to choose again: the line being changed (once the cart has loaded).
  const changeKey = search.get('change')
  const editing = changeKey && own ? cart.find((i) => itemKey(i) === changeKey && i.variantId === own.variantId) ?? null : null

  // Until the family taps a chip, the page starts where it can (or on the line being changed).
  const [touched, setTouched] = useState<ItemPicks | null>(null)
  const picks = touched ?? startingPicks(items, editing?.choices ?? [])
  const [photo, setPhoto] = useState(0)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState<number | null>(null)
  const [hint, setHint] = useState<string | null>(null)

  const choices = bundleChoices(items, picks)
  const toChoose = itemsToChoose(items, picks)
  const room = own ? bundleRoom(product, choices, cart) : 0
  const max = Math.max(1, room)
  const count = Math.min(qty, max)
  const full = own ? cartIsFull(cart, own.variantId, undefined, choices) : false
  const blocked = product.blocked
  const price = own ? paidUnitPrice(own) : product.priceRange.minCents
  const shownPrice = (own && priceShown([own])) || { label: formatCents(price), was: null, staff: false }
  const saving = savingLabel(product.savingCents)
  const taxNote = taxNoteLabel(product.tax, shop.taxMode)
  const category = shop.categories.find((c) => c.categoryId === product.categoryId)?.name
  const limitText = shownLimitLine(product)
  const kids = shop.viewer.signedIn ? shop.viewer.children : []
  const noChildFits = shop.viewer.signedIn && kids.length > 0 && (product.grades?.length ?? 0) > 0 && childrenFor(kids, product.grades).length === 0
  const images = product.images
  const shown = images[photo] ?? images[0]
  const thumbs = itemThumbs(product)

  const pick = (item: PublicBundleItem, index: number, value: string) => {
    const mine = picks[item.itemId] ?? item.options.map(() => null)
    setTouched({ ...picks, [item.itemId]: pickChoice(item.variants, mine, index, value, canChooseItemVariant) })
    setHint(null)
    setAdded(null)
  }

  const add = () => {
    if (!own) return
    if (!choices) {
      const first = toChoose[0]
      if (!first) return
      setHint(`${chooseItemLabel(first, picks)} first.`)
      document.getElementById(`bundle-item-${first.itemId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    if (editing && changeKey) {
      setCart(changeChoices(cart, changeKey, choices))
      router.push(shopHref(slug, 'cart'))
      return
    }
    if (room < 1 || full) return
    setCart(addItem(cart, own.variantId, count, own.maxQuantity, undefined, choices))
    setAdded(count)
    setQty(1)
    setHint(null)
  }

  // One main action (none when it can't be ordered).
  const action = (() => {
    if (!canShop || blocked === 'closed' || blocked === 'sold_out' || !own) return null
    if (blocked === 'families') return <FamiliesOnly viewer={shop.viewer} />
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
    if (editing) {
      return (
        <div className="flex items-center gap-3">
          <Link href={shopHref(slug, 'cart')} className={`${secondaryButton} shrink-0`}>Cancel</Link>
          <button type="button" onClick={add} className={`${primaryButton} flex-1`}>
            {choices ? 'Update your cart' : chooseItemLabel(toChoose[0] ?? items[0], picks)}
          </button>
        </div>
      )
    }
    const atLimit = Boolean(choices) && room < 1
    const label = choices ? `Add to cart · ${formatCents(price * count)}` : toChoose[0] ? chooseItemLabel(toChoose[0], picks) : 'Add to cart'
    return (
      <div className="flex items-center gap-3">
        <QuantityStepper value={count} max={max} onChange={(n) => { setQty(n); setAdded(null) }} name={product.name} disabled={!choices || atLimit || full} />
        <button type="button" onClick={add} disabled={atLimit || full} className={`${primaryButton} flex-1`}>
          {label}
        </button>
      </div>
    )
  })()

  const addedRow = added !== null && (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 transition duration-200 starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none">
      <span className="flex items-center gap-1.5 font-medium">
        <CheckCircleIcon className="h-5 w-5 text-emerald-500" aria-hidden="true" />
        {added > 1 ? `${added} added to your cart` : 'Added to your cart'}
      </span>
      <Link href={shopHref(slug, 'cart')} className={`${secondaryButton} !py-1.5 sm:!min-h-9`}>View cart</Link>
    </div>
  )

  const atLimitNote = added !== null || editing
    ? null
    : choices && canShop && !blocked && room < 1
      ? 'Your cart has the most of this you can order.'
      : full && canShop && !blocked
        ? `Your cart has ${CART_MAX_LINES} different items, the most one order can have.`
        : null

  const soldOutItem = blocked === 'sold_out' ? items.find((i) => i.variants.length > 0 && i.variants.every(isSoldOutItemVariant)) : null
  const unavailable =
    canShop && (blocked === 'closed' || blocked === 'sold_out') ? (
      <p className="rounded-xl bg-slate-100 px-4 py-3 text-center text-sm font-medium text-slate-600 lg:text-left">
        {blocked === 'closed' ? 'Ordering has closed for this.' : soldOutItem ? `Sold out: there’s no ${soldOutItem.name} left.` : 'Sold out.'}
      </p>
    ) : null

  return (
    <div className={`space-y-5 ${action ? 'pb-28 lg:pb-0' : ''}`}>
      <BackLink slug={slug} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        {/* Its photo, or its items' */}
        <div className="space-y-3">
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {shown ? (
              <ProductPhoto key={shown.url} src={shown.url} alt={shown.alt ?? product.name} className="transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none" />
            ) : (
              <ItemsCollage thumbs={thumbs} />
            )}
            {saving && (
              <span className="absolute left-3 top-3 rounded-full bg-amber-400 px-3 py-1 text-sm font-bold text-amber-950 shadow-sm">{saving}</span>
            )}
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
              {images.map((img, i) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => setPhoto(i)}
                  aria-label={`Photo ${i + 1} of ${images.length}${img.alt ? `: ${img.alt}` : ''}`}
                  aria-pressed={i === photo}
                  className={`aspect-square overflow-hidden rounded-xl border-2 bg-white transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${i === photo ? 'border-cyan-500' : 'border-transparent opacity-80 hover:opacity-100'}`}
                >
                  <ProductPhoto src={img.thumbUrl} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* The bundle */}
        <div className="space-y-5">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 normal-case tracking-normal text-amber-800 ring-1 ring-inset ring-amber-200">
                <GiftIcon className="h-3.5 w-3.5" aria-hidden="true" />Bundle
              </span>
              {category}
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{product.name}</h1>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <PriceTag shown={shownPrice} />
              {taxNote && <span className="text-sm text-slate-500">{taxNote}</span>}
              {saving && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">{saving}</span>}
            </p>
            {limitText && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-sm font-medium text-teal-800 ring-1 ring-inset ring-teal-200">
                <UserGroupIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {limitText}
              </p>
            )}
          </div>

          {product.description && <p className="whitespace-pre-line text-slate-700">{product.description}</p>}

          <section aria-labelledby="whats-in-it" className="space-y-2">
            <h2 id="whats-in-it" className="flex items-baseline justify-between gap-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              What’s in it
              <span className="font-medium normal-case tracking-normal text-slate-500">{itemCountLabel(items.length)}</span>
            </h2>
            <ul className={`${card} divide-y divide-slate-100`}>
              {items.map((item) => (
                <BundleItemRow key={item.itemId} item={item} picks={picks} wanted={Boolean(hint) && toChoose[0]?.itemId === item.itemId} onPick={(i, value) => pick(item, i, value)} />
              ))}
            </ul>
            <p className="min-h-5 text-sm" aria-live="polite">
              {hint ? <span className="hidden font-medium text-rose-600 lg:inline">{hint}</span> : null}
            </p>
          </section>

          {noChildFits && product.grades && (
            <Notice tone="warn">This is for {gradePhrase(product.grades)}, and none of your children are in {product.grades.length === 1 ? 'it' : 'those grades'}.</Notice>
          )}
          {editing && <Notice tone="info">Choose again, then update your cart. It keeps {editing.quantity > 1 ? `all ${editing.quantity}` : 'it'} on the same line.</Notice>}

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

/** One item: its photo, name and how many; a row of chips per option when there is something to choose. */
function BundleItemRow({ item, picks, wanted, onPick }: { item: PublicBundleItem; picks: ItemPicks; wanted: boolean; onPick: (index: number, value: string) => void }) {
  const chosen = chosenItemVariant(item, picks)
  const choices = picks[item.itemId] ?? item.options.map(() => null)
  const note = itemStockNote(chosen, item.quantity)
  const choosing = needsChoice(item)
  return (
    <li id={`bundle-item-${item.itemId}`} className={`scroll-mt-24 space-y-2.5 p-3.5 transition-colors duration-200 first:rounded-t-2xl last:rounded-b-2xl motion-reduce:transition-none sm:p-4 ${wanted ? 'bg-rose-50/60' : ''}`}>
      <div className="flex items-center gap-3">
        <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <ProductPhoto src={item.thumbUrl} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-slate-900">
            {item.name}
            {item.quantity > 1 && <span className="font-medium text-slate-500"> × {item.quantity}</span>}
          </p>
          <p className="text-xs text-slate-500">
            {!choosing ? (
              <span className="inline-flex items-center gap-1 text-emerald-700"><CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />Nothing to choose</span>
            ) : chosen ? (
              <span className="inline-flex items-center gap-1 font-medium text-cyan-800"><CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />{chosen.label}</span>
            ) : (
              'Choose below'
            )}
            {note && <span className="font-medium text-amber-700"> · {note}</span>}
          </p>
        </div>
      </div>
      {choosing && (
        <div className="space-y-2.5 sm:pl-15">
          {item.options.map((o, i) => (
            <OptionRow
              key={`${o.name}-${i}`}
              id={`bundle-item-${item.itemId}-option-${i}`}
              small
              name={o.name}
              label={`${item.name}, ${o.name}`}
              values={o.values}
              chosen={choices[i] ?? null}
              colours={optionKind(o.name) === 'colour'}
              state={(value) => choiceState(item.variants, choices, i, value, canChooseItemVariant, isSoldOutItemVariant)}
              onPick={(value) => onPick(i, value)}
            />
          ))}
        </div>
      )}
    </li>
  )
}

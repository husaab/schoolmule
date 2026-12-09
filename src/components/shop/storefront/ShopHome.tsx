'use client'

// A school's shop (/<school>/shop, mockup 1): its banner when it has one
// (slice 5: wide and short, the small copy on a phone), its name and a few
// words, the categories as chips, and a card per product with its photo,
// price and the one thing worth knowing before opening it (sold out, only 2
// left, ordering closed, sign in to order, order by a date). Two columns on a
// phone. A bundle's card (slice 7) says "Bundle", what's in it, and "Save
// $12.00" when it saves something; without a photo it shows its items'.
// Slice 8: a parent with more than one child sees one line about the
// sibling price; a staff member sees "Staff price $20.00" on the cards, the
// ordinary price crossed out, and "For families" on what needs a child.

import React, { useState } from 'react'
import Link from 'next/link'
import { GiftIcon, HomeIcon, TruckIcon } from '@heroicons/react/24/outline'
import { cardSubtitle, productBadge, productHref, quantityOf } from '@/lib/shopCart'
import { bundleSubtitle, isBundle, itemThumbs, savingLabel } from '@/lib/shopBundles'
import { cardPrice, isStaffViewer, siblingLine } from '@/lib/shopDiscounts'
import type { PublicProduct, PublicShop } from '@/services/types/shop'
import { useShop } from './ShopShell'
import { PerkLine, PriceTag } from './discountParts'
import { Badge, ItemsCollage, Placeholder, ProductPhoto, card } from './storefrontUi'

export default function ShopHome() {
  const { shop, slug, cart } = useShop()
  const [category, setCategory] = useState<string>('all')
  if (!shop) return <HomeSkeleton />

  // Every line of it, whoever each is for.
  const inCart = (p: PublicProduct) => p.variants.reduce((sum, v) => sum + quantityOf(cart, v.variantId), 0)
  const uncategorised = shop.products.some((p) => !p.categoryId)
  const showChips = shop.categories.length > 1 || (shop.categories.length === 1 && uncategorised)
  const shown = category === 'all' ? shop.products : shop.products.filter((p) => p.categoryId === category)

  return (
    <div className="space-y-6">
      <Intro shop={shop} />

      {showChips && (
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max gap-2" role="group" aria-label="Show a category">
            {[{ categoryId: 'all', name: 'All' }, ...shop.categories].map((c) => {
              const on = category === c.categoryId
              return (
                <button
                  key={c.categoryId}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c.categoryId)}
                  className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none sm:min-h-9 ${
                    on ? 'border-cyan-300 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-600 hover:border-cyan-200 hover:text-cyan-800'
                  }`}
                >
                  {c.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {shop.products.length === 0 ? (
        <div className={`${card} p-10 text-center`}>
          <p className="font-medium text-slate-900">Nothing in the shop just yet.</p>
          <p className="mt-1 text-sm text-slate-500">Please check back soon.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {shown.map((p) => (
            <li key={p.productId}>
              <ProductCard product={p} href={productHref(slug, p.productId)} inCart={inCart(p)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Intro({ shop }: { shop: PublicShop }) {
  const ways = [
    shop.fulfilment.pickup ? { icon: HomeIcon, label: 'Pick up at the office' } : null,
    shop.fulfilment.sendHome ? { icon: TruckIcon, label: 'Sent home with your child' } : null,
  ].filter(Boolean) as { icon: typeof HomeIcon; label: string }[]
  const banner = shop.bannerUrl || null
  // One line each, only for who it's for: the sibling price (a parent with two or more children), staff prices.
  const sibling = shop.viewer.signedIn ? siblingLine(shop.siblingPercent, shop.viewer.children.length) : null
  const staff = isStaffViewer(shop.viewer) && shop.products.some((p) => p.staffPriceRange || p.variants.some((v) => typeof v.staffPriceCents === 'number'))
  return (
    <section className={`${card} overflow-hidden ${banner ? '' : 'border-t-4 border-t-cyan-500'}`}>
      {banner && (
        <picture className="block aspect-[2/1] w-full overflow-hidden bg-gradient-to-br from-cyan-50 via-white to-teal-50 sm:aspect-[3/1]">
          {shop.bannerSmallUrl && <source media="(min-width: 640px)" srcSet={banner} />}
          <img src={shop.bannerSmallUrl || banner} alt="" decoding="async" className="h-full w-full object-cover object-center" />
        </picture>
      )}
      <div className="px-5 py-5 sm:px-7 sm:py-6">
        <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">{shop.name}</h1>
        {shop.name !== shop.schoolName && <p className="text-sm text-slate-500">{shop.schoolName}</p>}
        {/* On a phone the header has no room for it. */}
        {shop.paying.testMode && (
          <p className="mt-2 inline-block rounded-full border border-dashed border-slate-400 px-2.5 py-0.5 text-xs font-medium text-slate-600 sm:hidden">Test mode: no real money changes hands.</p>
        )}
        {shop.intro && <p className="mt-3 max-w-3xl whitespace-pre-line text-slate-700">{shop.intro}</p>}
        {ways.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
            {ways.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-1.5">
                <Icon className="h-4 w-4 text-teal-600" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        )}
        {(sibling || staff) && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {sibling && <PerkLine tone="amber">{sibling}</PerkLine>}
            {staff && <PerkLine>You’re signed in as staff, so you see staff prices.</PerkLine>}
          </div>
        )}
      </div>
    </section>
  )
}

function ProductCard({ product: p, href, inCart }: { product: PublicProduct; href: string; inCart: number }) {
  const badge = productBadge(p)
  const unavailable = p.blocked === 'sold_out' || p.blocked === 'closed'
  const cover = p.images[0]
  const bundle = isBundle(p)
  const saving = bundle && !unavailable ? savingLabel(p.savingCents) : null
  const price = cardPrice(p)
  return (
    <Link
      href={href}
      className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-2 shadow-sm transition duration-150 hover:-translate-y-0.5 hover:border-cyan-200 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 active:scale-[0.99] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-2.5"
    >
      <div className="relative aspect-square overflow-hidden rounded-xl border border-slate-100">
        {bundle && !cover ? (
          <ItemsCollage thumbs={itemThumbs(p)} dim={unavailable} />
        ) : (
          <ProductPhoto src={cover?.thumbUrl} alt={cover?.alt ?? ''} dim={unavailable} className="transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
        )}
        {badge && <Badge label={badge.label} tone={badge.tone} className="absolute left-2 top-2 max-w-[calc(100%-1rem)]" />}
        {bundle && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 shadow-sm">
            <GiftIcon className="h-3.5 w-3.5" aria-hidden="true" />Bundle
          </span>
        )}
        {inCart > 0 && (
          <span className="absolute bottom-2 right-2 rounded-full bg-cyan-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
            {inCart} in cart
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col px-1 pb-1 pt-2.5">
        <h2 className={`line-clamp-2 text-sm font-semibold leading-snug sm:text-[15px] ${unavailable ? 'text-slate-500' : 'text-slate-900'}`}>{p.name}</h2>
        <p className="mt-0.5 truncate text-xs text-slate-500 sm:text-sm">{bundle ? bundleSubtitle(p) : cardSubtitle(p)}</p>
        <p className="mt-auto flex flex-wrap items-baseline gap-x-1.5 pt-1.5">
          {price && <PriceTag shown={price} size="card" muted={unavailable} />}
          {saving && <span className="text-xs font-semibold text-amber-700 sm:text-sm">{saving}</span>}
        </p>
      </div>
    </Link>
  )
}

function HomeSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the shop">
      <div className={`${card} space-y-3 border-t-4 border-t-cyan-500 px-5 py-6 sm:px-7`}>
        <Placeholder className="h-8 w-64 max-w-full" />
        <Placeholder className="h-4 w-96 max-w-full" />
        <Placeholder className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex gap-2">
        {['w-14', 'w-24', 'w-28', 'w-36'].map((w) => <Placeholder key={w} className={`h-9 rounded-full ${w}`} />)}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="rounded-2xl border border-slate-200 bg-white p-2 sm:p-2.5">
            <Placeholder className="aspect-square w-full rounded-xl" />
            <Placeholder className="mt-3 h-4 w-3/4" />
            <Placeholder className="mt-2 h-3 w-1/2" />
            <Placeholder className="mt-3 h-4 w-1/3" />
          </li>
        ))}
      </ul>
    </div>
  )
}

'use client'

// Parent portal → Shop: the school's shop (its name and a few words, and Open
// the shop, or its closed message) and My orders under it: every order the
// parent placed while signed in, newest first, each saying where it is, what
// is still owed and the one thing to do next, and opening the family's own
// order page. A card order still waiting for payment has Finish paying, and
// while one does, that is the page's main button rather than Open the shop.
// Words: lib/parentShop (the storefront's and the order page's own).

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRightIcon,
  BuildingStorefrontIcon,
  CheckIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  ShoppingBagIcon,
} from '@heroicons/react/24/outline'
import ParentPageShell from '@/components/parent/ParentPageShell'
import { useUserStore } from '@/store/useUserStore'
import { parentShopOwner, useParentShopStore } from '@/store/useParentShopStore'
import {
  anyToFinish,
  familyPaymentWord,
  familyStatusChip,
  forWhomLabel,
  orderNextStep,
  owingSummary,
  shopCardView,
  type FamilyTone,
} from '@/lib/parentShop'
import { orderDay } from '@/lib/shopOrders'
import { formatCents } from '@/lib/paymentField'
import type { ParentOrder, ParentShop } from '@/services/types/shop'

// The parent portal's amber for the family's turn; the brand's cyan while the school has it.
const CHIP: Record<FamilyTone, string> = {
  act: 'border-amber-200 bg-amber-50 text-amber-800',
  progress: 'border-cyan-200 bg-cyan-50 text-cyan-800',
  ready: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  done: 'border-stone-200 bg-stone-100 text-stone-700',
  off: 'border-stone-200 bg-white text-stone-500',
}

const LINE: Record<FamilyTone, string> = {
  act: 'font-medium text-amber-800',
  progress: 'text-slate-600',
  ready: 'font-medium text-emerald-800',
  done: 'font-medium text-emerald-700',
  off: 'text-stone-500',
}

const mainButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition duration-150 hover:bg-amber-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100'
const quietButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white/80 px-5 py-2.5 text-sm font-semibold text-amber-800 transition duration-150 hover:bg-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100'

export default function ParentShopPage() {
  const user = useUserStore((s) => s.user)
  const owner = parentShopOwner(user)
  const shop = useParentShopStore((s) => (s.owner === owner ? s.shop : null))
  const failed = useParentShopStore((s) => s.owner === owner && s.failed)
  const load = useParentShopStore((s) => s.load)
  const [retrying, setRetrying] = useState(false)

  // Fresh each time the page opens (an order may have moved on); what the menu read shows meanwhile.
  useEffect(() => {
    if (owner) void load(true)
  }, [owner, load])

  const retry = () => {
    setRetrying(true)
    load(true).finally(() => setRetrying(false))
  }

  return (
    <ParentPageShell title="Shop" subtitle="Order from the school and see your orders.">
      {shop ? (
        <div className="space-y-6">
          <ShopCard shop={shop} quiet={anyToFinish(shop.orders)} />
          <MyOrders orders={shop.orders} />
        </div>
      ) : failed ? (
        <div role="alert" className="rounded-2xl border border-stone-200/70 bg-white p-8 text-center shadow-sm">
          <ExclamationTriangleIcon className="mx-auto mb-3 h-10 w-10 text-amber-400" aria-hidden="true" />
          <p className="font-semibold text-slate-900">The shop didn’t load</p>
          <p className="mt-1 text-sm text-slate-500">Check your connection and try again.</p>
          <button type="button" onClick={retry} disabled={retrying} className={`${mainButton} mt-5 disabled:opacity-60`}>
            {retrying ? 'Trying again…' : 'Try again'}
          </button>
        </div>
      ) : (
        <Loading />
      )}
    </ParentPageShell>
  )
}

function ShopCard({ shop, quiet }: { shop: ParentShop; quiet: boolean }) {
  const view = shopCardView(shop)
  return (
    <section
      aria-labelledby="shop-name"
      className={`rounded-2xl border p-5 sm:p-6 ${view.closed ? 'border-stone-200/70 bg-white shadow-sm' : 'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50'}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${view.closed ? 'bg-stone-100' : 'bg-white/80 shadow-sm'}`} aria-hidden="true">
            <BuildingStorefrontIcon className={`h-6 w-6 ${view.closed ? 'text-stone-400' : 'text-amber-600'}`} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 id="shop-name" className="text-lg font-semibold text-slate-900">{shop.name}</h2>
              {view.closed && <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CHIP.off}`}>Closed</span>}
            </div>
            {!view.closed && shop.intro && <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-slate-600">{shop.intro}</p>}
            {view.notice && <p className={`mt-1 whitespace-pre-line text-sm ${view.closed ? 'text-slate-600' : 'font-medium text-amber-900'}`}>{view.notice}</p>}
          </div>
        </div>
        {view.openHref && (
          <Link href={view.openHref} className={`${quiet ? quietButton : mainButton} w-full shrink-0 sm:w-auto`}>
            Open the shop
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </section>
  )
}

function MyOrders({ orders }: { orders: ParentOrder[] }) {
  const summary = owingSummary(orders)
  return (
    <section aria-labelledby="my-orders" className="overflow-hidden rounded-2xl border border-stone-200/70 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-stone-100 px-4 py-3 sm:px-5">
        <h2 id="my-orders" className="text-sm font-semibold text-slate-900">My orders</h2>
        {summary && (
          <p className={`flex items-center gap-1.5 text-sm ${LINE[summary.tone]}`}>
            {summary.tone === 'done' && <CheckIcon className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />}
            {summary.text}
          </p>
        )}
      </div>
      {orders.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50" aria-hidden="true">
            <ShoppingBagIcon className="h-7 w-7 text-amber-400" />
          </span>
          <p className="font-semibold text-slate-900">You haven’t ordered anything yet</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Orders you place while signed in show here, with where each one is.</p>
        </div>
      ) : (
        <ul className="divide-y divide-stone-100">
          {orders.map((o) => <OrderRow key={o.orderNumber} order={o} />)}
        </ul>
      )}
    </section>
  )
}

function OrderRow({ order: o }: { order: ParentOrder }) {
  const chip = familyStatusChip(o)
  const next = orderNextStep(o)
  const word = familyPaymentWord(o)
  const forWhom = forWhomLabel(o)
  const cancelled = o.status === 'cancelled'
  return (
    // The whole row opens the order page (the title's link stretches over it); Finish paying sits above it.
    <li className="group relative px-4 py-4 transition-colors duration-150 hover:bg-amber-50/40 motion-reduce:transition-none sm:px-5">
      <div className="flex gap-3 sm:gap-4">
        <Thumb src={o.thumbUrl} dim={cancelled} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 text-sm font-semibold text-slate-900">
              <Link
                href={o.orderPath}
                className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-amber-500"
              >
                Order #{o.orderNumber}
              </Link>
            </h3>
            <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CHIP[chip.tone]}`}>
              {chip.tone === 'done' && <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
              {chip.label}
            </span>
          </div>
          <p className={`mt-0.5 line-clamp-2 text-sm ${cancelled ? 'text-slate-500' : 'text-slate-700'}`}>{o.itemsSummary}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="whitespace-nowrap">{orderDay(o.placedAt)}</span>
            {forWhom && <> · {forWhom}</>}
          </p>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            {next.text && <p className={`min-w-0 text-sm ${LINE[next.tone]}`}>{next.text}</p>}
            <p className="ml-auto shrink-0 text-right text-sm">
              <span className={`font-semibold tabular-nums ${cancelled ? 'text-slate-400 line-through decoration-slate-300' : 'text-slate-900'}`}>{formatCents(o.totalCents)}</span>
              {word && <span className={`ml-2 text-xs ${LINE[word.tone]}`}>{word.label}</span>}
            </p>
          </div>
          {next.action && (
            <Link href={next.action.href} className={`${mainButton} relative z-10 mt-3 w-full sm:w-auto`}>
              {next.action.label}
            </Link>
          )}
        </div>
        <ChevronRightIcon className="hidden h-4 w-4 shrink-0 self-center text-stone-300 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none sm:block" aria-hidden="true" />
      </div>
    </li>
  )
}

/** The first item's photo, or a soft tile with a bag. */
function Thumb({ src, dim }: { src: string | null; dim: boolean }) {
  return (
    <span className={`block h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-amber-50 ${dim ? 'opacity-60 grayscale' : ''}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- a photo from the shop's own storage
        <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-amber-300" aria-hidden="true">
          <ShoppingBagIcon className="h-6 w-6" />
        </span>
      )}
    </span>
  )
}

/** Shaped like the card and the first orders, while they load. */
function Loading() {
  const block = 'block animate-pulse rounded-lg bg-stone-200/60 motion-reduce:animate-none'
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the shop">
      <div className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50/60 to-orange-50/60 p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className={`${block} h-12 w-12 shrink-0 rounded-xl`} />
          <div className="min-w-0 flex-1 space-y-2">
            <span className={`${block} h-5 w-48 max-w-full`} />
            <span className={`${block} h-4 w-72 max-w-full`} />
          </div>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-stone-200/70 bg-white shadow-sm">
        <div className="border-b border-stone-100 px-5 py-3"><span className={`${block} h-4 w-24`} /></div>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3 border-b border-stone-100 px-4 py-4 last:border-0 sm:px-5">
            <span className={`${block} h-14 w-14 shrink-0 rounded-xl`} />
            <div className="min-w-0 flex-1 space-y-2">
              <span className={`${block} h-4 w-40`} />
              <span className={`${block} h-4 w-full max-w-md`} />
              <span className={`${block} h-3 w-24`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

'use client'

// The frame around every page of a school's shop (/<school>/shop/...): the
// SchoolMule logo as on the public forms, a bar that stays at the top with
// the shop's name (always back to the shop) and the cart, and the footer.
// A signed-in parent also gets My orders beside the cart and Back to
// SchoolMule beside the logo (slice 4, from `viewer.ordersPath`).
// It loads the shop once for all its pages and keeps the family's cart (in
// this browser, one per school), as this viewer can send it: a guest's lines
// name no child, a parent's only their own, and with one child every line is
// theirs (slice 6). A closed shop shows its message here, in
// place of whichever page was asked for; staff with the Shop permission get
// a preview instead.
//
// Slice 8: the discount code a family applied is kept with the cart (in this
// browser, one per school) until the order is placed or it is removed; a
// staff member signed in sees "Signed in as … · Staff".

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowLeftIcon, BuildingStorefrontIcon, ClipboardDocumentListIcon, ExclamationTriangleIcon, ShoppingBagIcon } from '@heroicons/react/24/outline'
import { isApiError } from '@/services/apiClient'
import { getPublicShop } from '@/services/shopPublicService'
import type { PublicShop } from '@/services/types/shop'
import {
  PREVIEW_NOTICE,
  SHOP_CANT_ORDER,
  browserStorage,
  cartCount,
  cartForViewer,
  cartStorageKey,
  createCartStore,
  shopHref,
  type CartItem,
  type CartStore,
} from '@/lib/shopCart'
import { DEFAULT_CLOSED_MESSAGE } from '@/lib/shop'
import { codeStorageKey, createCodeStore, isStaffViewer, type CodeStore } from '@/lib/shopDiscounts'
import { PARENT_HOME_PATH } from '@/lib/parentShop'
import { Placeholder, card, primaryButton, secondaryButton } from './storefrontUi'

type Status = 'loading' | 'ready' | 'missing' | 'error'

interface ShopContextValue {
  slug: string
  shop: PublicShop | null
  status: Status
  /** Load the shop again (after a refusal that says something changed). */
  reload: () => void
  cart: CartItem[]
  setCart: (items: CartItem[]) => void
  count: number
  /** Ordering is possible here: open and able to be paid, or a staff preview (which stops at Place order). */
  canShop: boolean
  /** Slice 8: the discount code kept with the cart, in capitals, or null. */
  code: string | null
  setCode: (code: string | null) => void
}

const ShopContext = createContext<ShopContextValue | null>(null)

export function useShop(): ShopContextValue {
  const value = useContext(ShopContext)
  if (!value) throw new Error('useShop must be used inside ShopShell')
  return value
}

const EMPTY: CartItem[] = []

function useCartStore(slug: string): CartStore {
  // On the server there is no cart; the browser's is read after hydration.
  return useMemo(() => createCartStore(slug, typeof window === 'undefined' ? null : browserStorage()), [slug])
}

function useCodeStore(slug: string): CodeStore {
  return useMemo(() => createCodeStore(slug, typeof window === 'undefined' ? null : browserStorage()), [slug])
}

const NO_CODE = () => null

export default function ShopShell({ slug, children }: { slug: string; children: React.ReactNode }) {
  const pathname = usePathname()
  const [shop, setShop] = useState<PublicShop | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let live = true
    getPublicShop(slug)
      .then((data) => {
        if (!live) return
        setShop(data)
        setStatus('ready')
      })
      .catch((err) => {
        if (!live) return
        setStatus(isApiError(err) && err.status === 404 ? 'missing' : 'error')
      })
    return () => { live = false }
  }, [slug, tick])

  const store = useCartStore(slug)
  const stored = useSyncExternalStore(store.subscribe, store.get, () => EMPTY)
  const codes = useCodeStore(slug)
  const code = useSyncExternalStore(codes.subscribe, codes.get, NO_CODE)
  const viewer = shop?.viewer ?? null
  const cart = useMemo(() => cartForViewer(stored, viewer), [stored, viewer])
  // Another tab changed this school's cart.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === cartStorageKey(slug)) store.refresh()
      if (e.key === null || e.key === codeStorageKey(slug)) codes.refresh()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [slug, store, codes])

  const canShop = Boolean(shop && (shop.canTakeOrders || shop.preview))
  const value = useMemo<ShopContextValue>(
    () => ({ slug, shop, status, reload, cart, setCart: (items) => store.set(items), count: cartCount(cart), canShop, code, setCode: (c) => codes.set(c) }),
    [slug, shop, status, reload, cart, store, canShop, code, codes],
  )

  const closed = Boolean(shop && !shop.open && !shop.preview)
  const onCart = pathname?.endsWith('/shop/cart')
  // A signed-in parent's way to their orders and back to the parent portal.
  const ordersPath = shop?.viewer.ordersPath || null

  let body: React.ReactNode = children
  if (status === 'missing') body = <Missing />
  else if (status === 'error' && !shop) body = <LoadFailed onRetry={reload} />
  else if (closed && shop) body = <ClosedShop shop={shop} />

  return (
    <ShopContext.Provider value={value}>
      <div className="flex min-h-screen flex-col">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 sm:pt-6">
          <Link href="/" className="inline-block">
            <Image src="/logo/trimmedlogo.png" alt="SchoolMule" width={200} height={60} className="h-10 w-auto sm:h-14" priority />
          </Link>
          {ordersPath && (
            <Link
              href={PARENT_HOME_PATH}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-600 transition-colors duration-150 hover:text-cyan-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none"
            >
              <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
              Back to SchoolMule
            </Link>
          )}
        </div>

        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-slate-50/90 backdrop-blur supports-[backdrop-filter]:bg-slate-50/75">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4">
            <div className="flex min-w-0 items-center gap-2">
              {shop ? (
                <Link href={shopHref(slug)} className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-slate-900 transition-colors hover:text-cyan-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                  <BuildingStorefrontIcon className="hidden h-6 w-6 shrink-0 text-cyan-600 sm:block" aria-hidden="true" />
                  <span className="truncate font-display text-base font-semibold sm:text-lg">{shop.name}</span>
                </Link>
              ) : status === 'loading' ? (
                <Placeholder className="h-6 w-48" />
              ) : (
                <span className="font-display text-base font-semibold text-slate-900 sm:text-lg">School shop</span>
              )}
              {shop?.paying.testMode && (shop.open || shop.preview) && (
                <span className="hidden shrink-0 rounded-full border border-dashed border-slate-400 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline" title="No real money changes hands.">Test mode</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {(shop?.viewer.signedIn || isStaffViewer(shop?.viewer)) && shop?.viewer.name && (
                <span className="hidden items-center gap-1.5 text-sm text-slate-500 md:inline-flex">
                  Signed in as {shop.viewer.name}
                  {isStaffViewer(shop.viewer) && <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-inset ring-teal-200">Staff</span>}
                </span>
              )}
              {ordersPath && (
                <Link
                  href={ordersPath}
                  aria-label="My orders"
                  className={`${secondaryButton} !px-3 sm:!px-4`}
                >
                  <ClipboardDocumentListIcon className="h-5 w-5 text-cyan-600" aria-hidden="true" />
                  <span className="hidden min-[360px]:inline">My orders</span>
                </Link>
              )}
              {canShop && !closed && (
                <Link
                  href={shopHref(slug, 'cart')}
                  aria-current={onCart ? 'page' : undefined}
                  aria-label={`Cart, ${value.count} ${value.count === 1 ? 'item' : 'items'}`}
                  className={`${primaryButton} !min-h-11 !px-4`}
                >
                  <ShoppingBagIcon className="h-5 w-5" aria-hidden="true" />
                  <span className="hidden sm:inline">Cart</span>
                  <span
                    key={value.count}
                    className="min-w-6 rounded-full bg-white/25 px-1.5 text-center text-xs font-bold tabular-nums transition duration-200 starting:scale-125 motion-reduce:transition-none"
                  >
                    {value.count}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {shop?.preview && (
          <div className="border-b border-amber-200 bg-amber-50">
            <p className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm text-amber-900">
              <span className="font-medium">{PREVIEW_NOTICE}</span>
              <Link href="/admin-panel/shop/settings" className="font-medium text-amber-900 underline underline-offset-2">Open it in Shop settings</Link>
            </p>
          </div>
        )}
        {shop && shop.open && !shop.canTakeOrders && !shop.preview && (
          <div className="border-b border-amber-200 bg-amber-50" role="status">
            <p className="mx-auto w-full max-w-6xl px-4 py-2.5 text-sm font-medium text-amber-900">{SHOP_CANT_ORDER}</p>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 pt-5 sm:pt-8">{body}</main>

        <footer className="pb-8 text-center text-xs text-slate-400">
          Powered by <a href="https://schoolmule.ca" className="font-medium hover:text-slate-600">SchoolMule</a>
        </footer>
      </div>
    </ShopContext.Provider>
  )
}

function ClosedShop({ shop }: { shop: PublicShop }) {
  return (
    <div className={`${card} mx-auto max-w-xl border-t-4 border-t-cyan-500 p-8 text-center`}>
      <BuildingStorefrontIcon className="mx-auto h-12 w-12 text-cyan-300" aria-hidden="true" />
      <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">{shop.name}</h1>
      <p className="mt-1 text-sm text-slate-500">{shop.schoolName}</p>
      <p className="mt-4 whitespace-pre-line text-slate-700">{shop.closedMessage || DEFAULT_CLOSED_MESSAGE}</p>
    </div>
  )
}

function Missing() {
  return (
    <div className={`${card} mx-auto max-w-xl p-8 text-center`}>
      <ExclamationTriangleIcon className="mx-auto mb-3 h-12 w-12 text-slate-300" aria-hidden="true" />
      <h1 className="text-lg font-bold text-slate-900">Shop not found</h1>
      <p className="mt-1 text-sm text-slate-500">This link may be incorrect. Please contact the school.</p>
    </div>
  )
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={`${card} mx-auto max-w-xl p-8 text-center`}>
      <ExclamationTriangleIcon className="mx-auto mb-3 h-12 w-12 text-amber-300" aria-hidden="true" />
      <h1 className="text-lg font-bold text-slate-900">The shop didn’t load</h1>
      <p className="mt-1 text-sm text-slate-500">Check your connection and try again.</p>
      <button type="button" onClick={onRetry} className={`${primaryButton} mt-5`}>Try again</button>
    </div>
  )
}

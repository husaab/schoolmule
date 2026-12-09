'use client'

// Shop → Products: what the shop sells, in tabs On sale / Drafts / Archived.
// The arrows set the order families will see; the ⋯ menu edits, copies,
// puts on sale or takes off, archives, restores and deletes, and for a
// product on sale opens it in the shop or copies its link. The header has
// View shop and Copy shop link (the shop's path comes with the list). "New
// product" asks for a name and opens the new draft's editor.
//
// The whole list is loaded once and the tab and search narrow it here, so a
// move sends the full order with just two products swapped.
//
// Slice 7: a bundle has a "Bundle" chip and "3 items" where a product shows
// its sizes, its stock is its items', and the Bundles chip beside the tabs
// shows only bundles. Archiving a product that is in bundles on sale says
// which go back to drafts, before and after.

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArchiveBoxIcon,
  ArrowTopRightOnSquareIcon,
  ArrowUturnLeftIcon,
  CheckCircleIcon,
  DocumentDuplicateIcon,
  GiftIcon,
  LinkIcon,
  MagnifyingGlassIcon,
  PauseCircleIcon,
  PencilSquareIcon,
  PlusIcon,
  ShoppingBagIcon,
  TagIcon,
  TrashIcon,
} from '@heroicons/react/24/outline'
import EmptyState from '@/components/ui/EmptyState'
import { Button } from '@/components/shared/modalKit'
import KebabMenu, { type KebabItem } from '@/components/classes/shared/KebabMenu'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { errorMessage } from '@/components/finance/format'
import { useFilterParams } from '@/hooks/useFilterParams'
import { can } from '@/lib/permissions'
import {
  PRODUCT_TABS,
  isProductStatus,
  moveWithinGroup,
  productShopPath,
  productPriceLabel,
  lowMark,
  productStockSummary,
  statusChangedMessage,
  statusMoves,
  tabLabel,
  type StatusMove,
} from '@/lib/shop'
import { shownLimitLine } from '@/lib/shopLimits'
import {
  BUNDLES_FILTER,
  archiveMessage,
  archivedMessage,
  bundleStockSummary,
  bundlesOffSaleOf,
  isBundle,
  productFactsOf,
  productOf,
  productSearchMatches,
} from '@/lib/shopBundles'
import { isApiError } from '@/services/apiClient'
import { duplicateShopProduct, deleteShopProduct, listShopProducts, reorderShopProducts, setShopProductStatus } from '@/services/shopService'
import type { ShopProduct, ShopProductList, ShopProductStatus } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useShopOrdersStore } from '@/store/useShopOrdersStore'
import { useUserStore } from '@/store/useUserStore'
import NewProductModal from './NewProductModal'
import { CopyButton, CopyFallbackModal, ViewLink, absoluteUrl, copyText } from './CopyLink'
import { BundleChip, MoveButtons, ProductThumb, ShopPage, SmallSpinner, StatusChip, StockSummaryCell, shopCard } from './shopUi'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'

const editorHref = (productId: string) => `/admin-panel/shop/products/${encodeURIComponent(productId)}`

const STATUS_ICONS: Record<ShopProductStatus, React.ComponentType<React.SVGProps<SVGSVGElement>>> = {
  active: CheckCircleIcon,
  draft: PauseCircleIcon,
  archived: ArchiveBoxIcon,
}

const EMPTY_TAB: Record<ShopProductStatus, { title: string; description: string }> = {
  active: { title: 'Nothing on sale yet', description: 'Put a draft on sale once it has a price. It shows here, in the order families will see.' },
  draft: { title: 'No drafts', description: 'New products start here. Only staff can see a draft.' },
  archived: { title: 'Nothing archived', description: 'Archive a product you no longer sell. Past orders keep it, and you can restore it to drafts.' },
}

export default function ShopProducts() {
  const router = useRouter()
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  // AuthGuard sends away anyone without the shop, but not before the first render.
  const ready = !!user.id && can(user, 'shop')
  // The school's low mark (Shop settings), from the shop's summary the sidebar reads.
  const lowAt = lowMark(useShopOrdersStore((s) => s.lowStockAt))

  const { get, setParams } = useFilterParams()
  const tabParam = get('tab', 'active')
  const tab: ShopProductStatus = isProductStatus(tabParam) ? tabParam : 'active'
  // The Bundles chip beside the tabs (slice 7), kept in the URL with the tab.
  const onlyBundles = get('kind', '') === BUNDLES_FILTER
  const [query, setQuery] = useState('')

  const [list, setList] = useState<ShopProductList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const reload = () => setTick((t) => t + 1)

  const [creating, setCreating] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [copyFallback, setCopyFallback] = useState<string | null>(null)
  // Only the answer to the latest move counts, however the answers arrive.
  const moveSeq = useRef(0)

  useEffect(() => {
    if (!ready) return
    let live = true
    listShopProducts()
      .then((res) => { if (live) { setList(res.data); setError(null) } })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load your products')) })
    return () => { live = false }
  }, [ready, tick])

  const searching = query.trim().length > 0
  const inGroup = (p: ShopProduct) => p.status === tab && (!onlyBundles || isBundle(p))
  const inTab = (list?.products ?? []).filter(inGroup)
  const rows = inTab.filter((p) => productSearchMatches(p, query))
  const anyBundle = (list?.products ?? []).some(isBundle)
  // With the Bundles chip on, the tabs count bundles (the server's counts are every product's).
  const tabCounts = list && onlyBundles
    ? { active: 0, draft: 0, archived: 0, ...Object.fromEntries((['active', 'draft', 'archived'] as const).map((st) => [st, list.products.filter((p) => isBundle(p) && p.status === st).length])) }
    : list?.counts
  const showSold = (list?.products ?? []).some((p) => p.soldCount > 0)

  const move = (p: ShopProduct, delta: -1 | 1) => {
    if (!list) return
    const next = moveWithinGroup(list.products, (x) => x.productId, p.productId, delta, inGroup)
    if (!next) return
    const before = list
    const seq = ++moveSeq.current
    setList({ ...list, products: next })
    reorderShopProducts(next.map((x) => x.productId))
      .then((res) => { if (seq === moveSeq.current) setList(res.data) })
      .catch((err) => {
        if (seq !== moveSeq.current) return
        setList(before)
        notify(errorMessage(err, 'Could not change the order'), 'error')
      })
  }

  const showNotReady = (p: ShopProduct, problems: string[]) =>
    setConfirm({
      title: 'Not ready to go on sale',
      subtitle: p.name,
      tone: 'warning',
      icon: TagIcon,
      message: 'Fix these in the product first. Everything else is saved as it is.',
      consequences: { title: 'Still to do', items: problems },
      confirmLabel: 'Open the product',
      onConfirm: async () => router.push(editorHref(p.productId)),
    })

  const setStatus = async (p: ShopProduct, to: ShopProductStatus) => {
    const res = await setShopProductStatus(p.productId, to)
    reload()
    const name = productOf(res.data).name
    // Archiving a product in bundles on sale takes them back to drafts: say which.
    const offSale = to === 'archived' ? bundlesOffSaleOf(res.data) : []
    notify(offSale.length ? archivedMessage(name, offSale) : statusChangedMessage(name, p.status, to), 'success')
  }

  const runMove = async (p: ShopProduct, m: StatusMove) => {
    if (m.to === 'active' && p.saleProblems.length > 0) return showNotReady(p, p.saleProblems)
    if (m.confirm) {
      const archiving = m.to === 'archived'
      return setConfirm({
        title: archiving ? `Archive ${p.name}?` : `Take ${p.name} off sale?`,
        tone: 'warning',
        icon: archiving ? ArchiveBoxIcon : PauseCircleIcon,
        message: archiving ? archiveMessage(p) : 'It goes back to drafts, so families can’t order it until you put it on sale again.',
        confirmLabel: archiving ? 'Archive' : 'Take off sale',
        onConfirm: () => setStatus(p, m.to),
      })
    }
    setBusyId(p.productId)
    try {
      await setStatus(p, m.to)
    } catch (err) {
      if (isApiError(err) && err.code === 'NOT_READY') {
        const problems = (err.data as { problems?: string[] } | null)?.problems
        showNotReady(p, problems?.length ? problems : [err.message])
        reload()
      } else {
        notify(errorMessage(err, 'Could not change it'), 'error')
      }
    } finally {
      setBusyId(null)
    }
  }

  const duplicate = async (p: ShopProduct) => {
    setBusyId(p.productId)
    try {
      const res = await duplicateShopProduct(p.productId)
      notify(isBundle(p) ? 'Copy made as a draft, with its items. Photos aren’t copied, so add them to the copy.' : 'Copy made as a draft. Photos aren’t copied, so add them to the copy.', 'success')
      router.push(editorHref(res.data.productId))
    } catch (err) {
      notify(errorMessage(err, 'Could not copy it'), 'error')
      setBusyId(null)
    }
  }

  const askDelete = (p: ShopProduct) =>
    setConfirm({
      title: `Delete ${p.name}?`,
      icon: TrashIcon,
      tone: 'danger',
      message: 'Nobody has ordered it, so it can be deleted. This can’t be undone.',
      consequences: { title: 'What happens', items: [isBundle(p) ? 'It is removed from your shop, with its list of items (the items themselves stay)' : 'It is removed from your shop, with its options and stock', 'Its photos are deleted too'] },
      confirmLabel: 'Delete product',
      onConfirm: async () => {
        await deleteShopProduct(p.productId)
        reload()
        notify(`${p.name} deleted`, 'success')
      },
    })

  const shopPath = list?.shop?.path ?? null

  const copyProductLink = async (p: ShopProduct) => {
    if (!shopPath) return
    const url = absoluteUrl(productShopPath(shopPath, p.productId))
    if (await copyText(url)) notify(`Link to ${p.name} copied`, 'success')
    else setCopyFallback(url)
  }

  // A product is in the shop only while on sale.
  const shopItems = (p: ShopProduct): KebabItem[] =>
    shopPath && p.status === 'active'
      ? [
          { key: 'view', label: 'View in shop', icon: ArrowTopRightOnSquareIcon, separatorBefore: true, onSelect: () => window.open(productShopPath(shopPath, p.productId), '_blank', 'noopener') },
          { key: 'copy', label: 'Copy link', icon: LinkIcon, onSelect: () => void copyProductLink(p) },
        ]
      : []

  const menuFor = (p: ShopProduct): KebabItem[] => [
    { key: 'edit', label: 'Edit', icon: PencilSquareIcon, onSelect: () => router.push(editorHref(p.productId)) },
    { key: 'duplicate', label: 'Duplicate', icon: DocumentDuplicateIcon, onSelect: () => void duplicate(p) },
    ...shopItems(p),
    ...statusMoves(p.status).map((m, i) => ({
      key: `status-${m.to}`,
      label: m.label,
      icon: m.to === 'draft' && p.status === 'archived' ? ArrowUturnLeftIcon : STATUS_ICONS[m.to],
      separatorBefore: i === 0,
      onSelect: () => void runMove(p, m),
    })),
    ...(p.canDelete ? [{ key: 'delete', label: 'Delete', icon: TrashIcon, tone: 'danger' as const, separatorBefore: true, onSelect: () => askDelete(p) }] : []),
  ]

  // A bundle has no stock of its own: its items' sold-out and low ones, or "From its items".
  const stockSummaryOf = (p: ShopProduct, chips: number) => (isBundle(p) ? bundleStockSummary(p.items ?? [], chips) : productStockSummary(p, chips, lowAt))

  const actions = (p: ShopProduct, i: number) => (
    <div className="flex items-center justify-end gap-0.5">
      <MoveButtons
        name={p.name}
        onMove={(d) => move(p, d)}
        canUp={!searching && i > 0}
        canDown={!searching && i < rows.length - 1}
        upLabel="Move up the shop"
        downLabel="Move down the shop"
      />
      <KebabMenu label={`Options for ${p.name}`} items={menuFor(p)} busy={busyId === p.productId} />
    </div>
  )

  const nameCell = (p: ShopProduct) => (
    <div className="flex min-w-0 items-center gap-3">
      <ProductThumb url={p.images[0]?.thumbUrl ?? (isBundle(p) ? p.items?.find((i) => i.thumbUrl)?.thumbUrl : null)} alt="" />
      <div className="min-w-0">
        <Link href={editorHref(p.productId)} className="line-clamp-2 break-words font-medium text-slate-900 hover:text-cyan-700" title={p.name}>
          {p.name}
        </Link>
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
          {isBundle(p) && <BundleChip />}
          <span className="truncate">{productFactsOf(p)}</span>
        </p>
        {shownLimitLine(p) && <p className="truncate text-xs font-medium text-teal-700" title={shownLimitLine(p) ?? undefined}>{shownLimitLine(p)}</p>}
      </div>
    </div>
  )

  const renderBody = () => {
    if (error && !list) {
      return (
        <div className={`${shopCard} p-6`}>
          <p role="alert" className="text-sm text-rose-600">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
        </div>
      )
    }
    if (!list) return <div className={shopCard}><SmallSpinner /></div>
    if (list.products.length === 0) {
      return (
        <div className={shopCard}>
          <EmptyState
            icon={ShoppingBagIcon}
            iconClassName="text-cyan-300"
            className="py-14"
            title="Your shop has no products yet"
            description="A product is something your shop sells: a polo shirt, a hoodie, an agenda. Give it a price, its sizes or colours and a photo or two. It stays a draft, seen only by staff, until you put it on sale."
            action={<Button onClick={() => setCreating(true)}><PlusIcon className="h-4 w-4" />New product</Button>}
          />
        </div>
      )
    }
    return (
      <div className={`${shopCard} overflow-hidden`}>
        {rows.length === 0 ? (
          searching ? (
            <EmptyState icon={MagnifyingGlassIcon} title={`No products match “${query.trim()}”`} description="Try another word, or another tab." />
          ) : onlyBundles ? (
            <EmptyState
              icon={GiftIcon}
              iconClassName="text-amber-300"
              title={tab === 'active' ? 'No bundles on sale' : tab === 'draft' ? 'No bundles in drafts' : 'No archived bundles'}
              description="A bundle sells several of your products at one price, each in the family’s own size: a starter kit, a spirit pack."
              action={tab !== 'archived' && <Button onClick={() => setCreating(true)}><PlusIcon className="h-4 w-4" />New bundle</Button>}
            />
          ) : (
            <EmptyState icon={TagIcon} title={EMPTY_TAB[tab].title} description={EMPTY_TAB[tab].description} />
          )
        ) : (
          <>
            {/* Wide screens: a table */}
            <table className="hidden w-full text-sm lg:table">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  {showSold && <th className="px-4 py-3 text-right">Sold</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3"><span className="sr-only">Order and options</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr key={p.productId} className="border-b border-slate-50 last:border-0 hover:bg-cyan-50/20">
                    <td className="max-w-[320px] px-5 py-3">{nameCell(p)}</td>
                    <td className="max-w-[160px] truncate px-4 py-3">{p.categoryName ?? <span className="text-slate-400">None</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      {p.priceRange || p.priceCents != null ? productPriceLabel(p) : <span className="text-slate-400">No price</span>}
                    </td>
                    <td className="max-w-[260px] px-4 py-3"><StockSummaryCell summary={stockSummaryOf(p, 3)} /></td>
                    {showSold && <td className="px-4 py-3 text-right tabular-nums">{p.soldCount}</td>}
                    <td className="px-4 py-3"><StatusChip product={p} /></td>
                    <td className="px-3 py-2">{actions(p, i)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Phones and tablets: one card per product */}
            <ul className="divide-y divide-slate-100 lg:hidden">
              {rows.map((p, i) => (
                <li key={p.productId} className="flex items-start gap-2 px-4 py-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {nameCell(p)}
                    <p className="pl-14 text-xs text-slate-600">
                      <span className="tabular-nums">{productPriceLabel(p)}</span>
                      {p.categoryName && <span className="text-slate-500"> · {p.categoryName}</span>}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pl-14 text-xs">
                      <StatusChip product={p} />
                      <StockSummaryCell summary={stockSummaryOf(p, 2)} />
                    </div>
                  </div>
                  {actions(p, i)}
                </li>
              ))}
            </ul>
          </>
        )}
        {searching && rows.length > 1 && (
          <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">Clear the search to change the order.</p>
        )}
      </div>
    )
  }

  return (
    <ShopPage>
      <AdminBackLink className="-mb-2 self-start" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ShoppingBagIcon className="h-7 w-7 text-cyan-500" />
            Products
          </h1>
          <p className="mt-1 text-slate-500">What your shop sells. Drafts are only visible to staff.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {shopPath && (
            <>
              <ViewLink path={shopPath} />
              <CopyButton text={absoluteUrl(shopPath)} label="Copy shop link" />
            </>
          )}
          <Button onClick={() => setCreating(true)}><PlusIcon className="h-4 w-4" />{onlyBundles ? 'New bundle' : 'New product'}</Button>
        </div>
      </div>

      {list && list.products.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-2">
            <div className="flex max-w-full gap-5 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Products by status">
              {PRODUCT_TABS.map((t) => (
                <button
                  key={t.status}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.status}
                  onClick={() => setParams({ tab: t.status === 'active' ? null : t.status })}
                  className={`-mb-px shrink-0 border-b-2 px-0.5 pb-2 text-sm font-medium transition-colors ${tab === t.status ? 'border-cyan-600 text-cyan-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
                >
                  {tabLabel(t.status, tabCounts)}
                </button>
              ))}
            </div>
            {(anyBundle || onlyBundles) && (
              <button
                type="button"
                aria-pressed={onlyBundles}
                onClick={() => setParams({ kind: onlyBundles ? null : BUNDLES_FILTER })}
                className={`mb-1 inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${
                  onlyBundles ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-white text-slate-600 hover:border-amber-200 hover:text-amber-900'
                }`}
              >
                <GiftIcon className="h-4 w-4" aria-hidden="true" />
                Bundles
              </button>
            )}
          </div>
          <div className="relative sm:w-64">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
          </div>
        </div>
      )}

      {renderBody()}

      <NewProductModal
        isOpen={creating}
        startKind={onlyBundles ? 'bundle' : 'product'}
        onClose={() => setCreating(false)}
        onCreated={(p) => {
          setCreating(false)
          notify(`${p.name} made as a draft`, 'success')
          router.push(editorHref(p.productId))
        }}
      />
      <ConfirmActionModal request={confirm} onClose={() => setConfirm(null)} />
      <CopyFallbackModal text={copyFallback} onClose={() => setCopyFallback(null)} />
    </ShopPage>
  )
}

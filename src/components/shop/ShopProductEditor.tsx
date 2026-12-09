'use client'

// Shop → Products → one product, on one page: its name and price and who can
// buy it, photos, options and stock, and when it can be ordered, with
// "Before it can go on sale" beside them.
//
// Details and options are edited as drafts and sent by Save (details first,
// then options, each only when changed). A refused save keeps every edit and
// shows the server's words beside what they concern. Photos save as they
// go (ProductPhotos) and never hold up the rest of the page. Leaving with
// unsaved edits, or with photos still going up, asks first. A product on
// sale has View in shop and Copy link in the header; a draft says when it
// will be in the shop instead.
//
// Slice 7: a bundle is this same editor with its options section swapped for
// "What's in it" (BundleItems), saved with PUT …/items; its price says what
// the items cost on their own and the saving, and its checklist is its own.
// An ordinary product in bundles says so under its name, and archiving it
// says which bundles go back to drafts, before and after.
//
// Slice 8: a Staff price box beside Price (a bundle has one too), a Staff
// price column in the combinations once there is one, and "No discounts on
// this" in Who can buy it.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArchiveBoxIcon,
  ArrowLeftIcon,
  ArrowUturnLeftIcon,
  CheckIcon,
  DocumentDuplicateIcon,
  ExclamationTriangleIcon,
  GiftIcon,
  PauseCircleIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline'
import EmptyState from '@/components/ui/EmptyState'
import { Button, Field, inputClass, selectClass, textareaClass } from '@/components/shared/modalKit'
import KebabMenu, { type KebabItem } from '@/components/classes/shared/KebabMenu'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { errorMessage } from '@/components/finance/format'
import { can } from '@/lib/permissions'
import {
  AVAILABILITY_NOTE_MAX,
  CATEGORY_NAME_MAX,
  DESCRIPTION_MAX,
  NOT_IN_SHOP_YET,
  PRODUCT_NAME_MAX,
  categoryNameProblem,
  detailsDirty,
  detailsDraftFrom,
  detailsPatch,
  detailsProblems,
  errorPlace,
  findCategoryByName,
  lowMark,
  normalizeOptions,
  productShopPath,
  productTaxChoices,
  productWhoChoices,
  saleChecklist,
  shortDate,
  statusChangedMessage,
  taxModeHint,
  worthAdding,
  type ChecklistItem,
  type DetailsDraft,
  type DetailsField,
} from '@/lib/shop'
import { optionsDirty, optionsDraftFrom, optionsPayload, optionsProblems, type OptionsDraft } from '@/lib/shopOptions'
import { parseDollars } from '@/lib/paymentField'
import {
  archiveMessage,
  archivedMessage,
  bundleChecklist,
  bundleWorthAdding,
  bundlesOffSaleOf,
  inBundlesLabel,
  isBundle,
  itemsCost,
  itemsDirty,
  itemsDraftFrom,
  itemsPayload,
  itemsProblem,
  priceLine,
  productOf,
  type ItemsDraft,
} from '@/lib/shopBundles'
import { productEditorHref } from '@/lib/shopOrders'
import { isApiError } from '@/services/apiClient'
import {
  createShopCategory,
  deleteShopProduct,
  duplicateShopProduct,
  getShopProduct,
  getShopSettings,
  listShopCategories,
  listShopProducts,
  saveBundleItems,
  saveShopVariants,
  setShopProductStatus,
  updateShopProduct,
} from '@/services/shopService'
import type { ShopCategory, ShopImage, ShopProduct, ShopProductStatus, ShopSettings } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { LeaveConfirmModal, useLeaveGuard } from './LeaveGuard'
import BundleItems from './BundleItems'
import ProductOptions from './ProductOptions'
import ProductPhotos from './ProductPhotos'
import WhoCanBuy from './WhoCanBuy'
import { BundleChip, ErrorBanner, FieldError, ShopPage, SmallSpinner, StatusChip, invalidClass, shopCard } from './shopUi'
import { CopyButton, ViewLink, absoluteUrl } from './CopyLink'

const LIST_HREF = '/admin-panel/shop/products'
const SETTINGS_HREF = '/admin-panel/shop/settings'
const NEW_CATEGORY = '__new__'
const BREAKS_SALE = 'It’s on sale, so this change wasn’t saved. Fix it, or take it off sale first.'
const OFFLINE_SAVE = 'Couldn’t reach SchoolMule, so nothing was saved. Your changes are still here; try again.'

interface SaveErrors {
  fields: Partial<Record<DetailsField, string>>
  sizes: string | null
  /** A bundle's items (slice 7). */
  items: string | null
  general: string | null
}
const NO_ERRORS: SaveErrors = { fields: {}, sizes: null, items: null, general: null }

const sectionTitle = 'text-[11px] font-semibold uppercase tracking-wider text-slate-400'

export default function ShopProductEditor({ productId }: { productId: string }) {
  const router = useRouter()
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const ready = !!user.id && can(user, 'shop')
  const canFinance = can(user, 'finance')

  const [product, setProduct] = useState<ShopProduct | null>(null)
  // Photos are their own state: only photo changes answer for them.
  const [images, setImages] = useState<ShopImage[]>([])
  const [loadError, setLoadError] = useState<{ message: string; missing: boolean } | null>(null)
  const [tick, setTick] = useState(0)
  const [settings, setSettings] = useState<ShopSettings | null>(null)
  const [settingsFailed, setSettingsFailed] = useState(false)
  const [categories, setCategories] = useState<ShopCategory[] | null>(null)

  const [details, setDetails] = useState<DetailsDraft | null>(null)
  const [sizes, setSizes] = useState<OptionsDraft | null>(null)
  // A bundle's items, and the school's products to add from and price them (slice 7).
  const [items, setItems] = useState<ItemsDraft | null>(null)
  const [allProducts, setAllProducts] = useState<ShopProduct[] | null>(null)
  // Problems show once Save has been tried.
  const [tried, setTried] = useState(false)
  const [errors, setErrors] = useState<SaveErrors>(NO_ERRORS)
  const [saving, setSaving] = useState(false)
  const [statusBusy, setStatusBusy] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [uploadsPending, setUploadsPending] = useState(0)

  useEffect(() => {
    if (!ready) return
    let live = true
    getShopProduct(productId)
      .then((res) => {
        if (!live) return
        setProduct(res.data)
        setImages(res.data.images)
        setDetails(detailsDraftFrom(res.data))
        setSizes(optionsDraftFrom(res.data))
        setItems(itemsDraftFrom(res.data))
        setLoadError(null)
      })
      .catch((err) => {
        if (!live) return
        const missing = isApiError(err) && err.status === 404
        setLoadError({ message: missing ? 'This product isn’t in your shop. It may have been deleted.' : errorMessage(err, 'Could not load the product'), missing })
      })
    return () => { live = false }
  }, [ready, productId, tick])

  useEffect(() => {
    if (!ready) return
    let live = true
    getShopSettings()
      .then((res) => { if (live) setSettings(res.data) })
      // Without them the tax picker offers the product's own rate only.
      .catch(() => { if (live) setSettingsFailed(true) })
    listShopCategories()
      .then((res) => { if (live) setCategories(res.data) })
      .catch(() => { if (live) setCategories([]) })
    return () => { live = false }
  }, [ready])

  // A bundle adds from the school's products, and prices its items from them.
  const bundle = isBundle(product)
  useEffect(() => {
    if (!ready || !bundle) return
    let live = true
    listShopProducts()
      .then((res) => { if (live) setAllProducts(res.data.products) })
      .catch(() => { if (live) setAllProducts([]) })
    return () => { live = false }
  }, [ready, bundle])

  const partsDirty = Boolean(product && (bundle ? items && itemsDirty(items, product) : sizes && optionsDirty(sizes, product)))
  const dirty = Boolean(product && details && sizes && items && (detailsDirty(details, product) || partsDirty))
  const guard = useLeaveGuard(dirty || uploadsPending > 0)

  if (!product || !details || !sizes || !items) {
    return (
      <ShopPage width="max-w-6xl">
        <Link href={LIST_HREF} className="inline-flex items-center gap-1.5 self-start text-sm text-slate-500 hover:text-cyan-600">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to products
        </Link>
        {loadError ? (
          <div className={shopCard}>
            <EmptyState
              icon={ExclamationTriangleIcon}
              iconClassName="text-rose-300"
              title={loadError.missing ? 'Product not found' : 'Could not load the product'}
              description={loadError.message}
              action={!loadError.missing && <Button variant="secondary" onClick={() => setTick((t) => t + 1)}>Try again</Button>}
            />
          </div>
        ) : (
          <div className={shopCard}><SmallSpinner className="py-20" /></div>
        )}
      </ShopPage>
    )
  }

  const shownProblems = tried ? detailsProblems(details) : {}
  const sizeProblems = tried && !bundle ? optionsProblems(sizes, details.priceText) : null
  const itemProblem = tried && bundle && itemsDirty(items, product) ? itemsProblem(items) : null
  const fieldError = (f: DetailsField) => shownProblems[f] ?? errors.fields[f] ?? null

  const edit = <K extends DetailsField>(field: K, value: DetailsDraft[K]) => {
    setDetails({ ...details, [field]: value })
    if (errors.fields[field]) setErrors((e) => ({ ...e, fields: { ...e.fields, [field]: undefined } }))
  }

  const editSizes = (next: OptionsDraft) => {
    setSizes(next)
    if (errors.sizes) setErrors((e) => ({ ...e, sizes: null }))
  }

  const editItems = (next: ItemsDraft) => {
    setItems(next)
    if (errors.items) setErrors((e) => ({ ...e, items: null }))
  }

  const revealProblem = () =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('[data-shop-editor] [aria-invalid="true"], [data-shop-editor] [role="alert"]')
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) el.focus({ preventScroll: true })
    })

  const refused = (err: unknown, part: 'details' | 'sizes' | 'items'): SaveErrors => {
    if (!isApiError(err)) return { ...NO_ERRORS, general: OFFLINE_SAVE }
    const message = err.message
    const breaks = err.code === 'WOULD_BREAK_SALE'
    if (part === 'items') return { ...NO_ERRORS, items: message, general: breaks ? BREAKS_SALE : null }
    const place = part === 'sizes' ? 'sizes' : errorPlace(message, err.data)
    if (place === 'sizes') return { ...NO_ERRORS, sizes: message, general: breaks ? BREAKS_SALE : null }
    if (place) return { ...NO_ERRORS, fields: { [place]: message }, general: breaks ? BREAKS_SALE : null }
    return { ...NO_ERRORS, general: breaks ? `${BREAKS_SALE} ${message}` : message }
  }

  /** Saves what changed. The saved product, or null when something was refused (every edit is kept). */
  const save = async (): Promise<ShopProduct | null> => {
    setTried(true)
    const partsProblem = bundle ? (itemsDirty(items, product) ? itemsProblem(items) : null) : optionsProblems(sizes, details.priceText).first
    if (Object.keys(detailsProblems(details)).length > 0 || partsProblem) {
      setErrors(NO_ERRORS)
      revealProblem()
      return null
    }
    setSaving(true)
    setErrors(NO_ERRORS)
    let current = product
    const sent = details
    try {
      const patch = detailsPatch(details, product)
      if (Object.keys(patch).length > 0) {
        try {
          const res = await updateShopProduct(product.productId, patch)
          current = res.data
          setProduct(current)
          // Typed on while it saved: keep that; otherwise show the saved values.
          setDetails((d) => (d === sent ? detailsDraftFrom(current) : d))
        } catch (err) {
          setErrors(refused(err, 'details'))
          revealProblem()
          return null
        }
      }
      if (bundle && itemsDirty(items, current)) {
        try {
          const res = await saveBundleItems(product.productId, itemsPayload(items))
          current = res.data
          setProduct(current)
          setItems(itemsDraftFrom(current))
        } catch (err) {
          setErrors(refused(err, 'items'))
          revealProblem()
          return null
        }
      }
      if (!bundle && optionsDirty(sizes, current)) {
        try {
          const res = await saveShopVariants(product.productId, optionsPayload(sizes))
          current = res.data
          setProduct(current)
          setSizes(optionsDraftFrom(current))
          // A renamed or removed value renames or unties its photos; nothing else is changing them while none is going up.
          if (uploadsPending === 0) setImages(current.images)
        } catch (err) {
          setErrors(refused(err, 'sizes'))
          revealProblem()
          return null
        }
      }
      setTried(false)
      notify('Saved', 'success')
      return current
    } finally {
      setSaving(false)
    }
  }

  const applyStatus = async (to: ShopProductStatus) => {
    const from = product.status
    const res = await setShopProductStatus(product.productId, to)
    const next = productOf(res.data)
    setProduct(next)
    // Archiving a product in bundles on sale takes them back to drafts: say which.
    const offSale = to === 'archived' ? bundlesOffSaleOf(res.data) : []
    notify(offSale.length ? archivedMessage(next.name, offSale) : statusChangedMessage(next.name, from, to), 'success')
  }

  const putOnSale = async () => {
    let current: ShopProduct | null = product
    if (dirty) current = await save()
    if (!current) return
    if (current.saleProblems.length > 0) {
      notify('Not ready yet. See what it still needs.', 'error')
      return
    }
    setStatusBusy(true)
    try {
      await applyStatus('active')
    } catch (err) {
      if (isApiError(err) && err.code === 'NOT_READY') {
        const problems = (err.data as { problems?: string[] } | null)?.problems
        if (problems) setProduct((p) => (p ? { ...p, saleProblems: problems } : p))
      }
      notify(errorMessage(err, 'Could not put it on sale'), 'error')
    } finally {
      setStatusBusy(false)
    }
  }

  const restore = async () => {
    setStatusBusy(true)
    try {
      await applyStatus('draft')
    } catch (err) {
      notify(errorMessage(err, 'Could not restore it'), 'error')
    } finally {
      setStatusBusy(false)
    }
  }

  const askTakeOff = () =>
    setConfirm({
      title: `Take ${product.name} off sale?`,
      icon: PauseCircleIcon,
      tone: 'warning',
      message: 'It goes back to drafts, so families can’t order it until you put it on sale again.',
      confirmLabel: 'Take off sale',
      onConfirm: () => applyStatus('draft'),
    })

  const askArchive = () =>
    setConfirm({
      title: `Archive ${product.name}?`,
      icon: ArchiveBoxIcon,
      tone: 'warning',
      message: archiveMessage(product),
      confirmLabel: 'Archive',
      onConfirm: () => applyStatus('archived'),
    })

  const askDelete = () =>
    setConfirm({
      title: `Delete ${product.name}?`,
      icon: TrashIcon,
      tone: 'danger',
      message: 'Nobody has ordered it, so it can be deleted. This can’t be undone.',
      consequences: {
        title: 'What happens',
        items: [
          bundle ? 'It is removed from your shop, with its list of items (the items themselves stay)' : 'It is removed from your shop, with its options and stock',
          'Its photos are deleted too',
          ...(dirty ? ['Your unsaved changes go with it'] : []),
        ],
      },
      confirmLabel: 'Delete product',
      onConfirm: async () => {
        await deleteShopProduct(product.productId)
        notify(`${product.name} deleted`, 'success')
        router.push(LIST_HREF)
      },
    })

  const duplicate = async () => {
    setStatusBusy(true)
    try {
      const res = await duplicateShopProduct(product.productId)
      notify(bundle ? 'Copy made as a draft, with its items. Photos aren’t copied, so add them to the copy.' : 'Copy made as a draft. Photos aren’t copied, so add them to the copy.', 'success')
      router.push(`${LIST_HREF}/${encodeURIComponent(res.data.productId)}`)
    } catch (err) {
      notify(errorMessage(err, 'Could not copy it'), 'error')
      setStatusBusy(false)
    }
  }

  // Duplicate and Archive are buttons beside it; the menu keeps what can't be undone.
  const moreItems: KebabItem[] = product.canDelete
    ? [{ key: 'delete', label: 'Delete', icon: TrashIcon, tone: 'danger', onSelect: askDelete }]
    : []

  const shopPath = settings?.shopPath ?? null
  const checklist = bundle ? bundleChecklist(product.saleProblems) : saleChecklist(product.saleProblems)
  const ready4sale = product.saleProblems.length === 0
  const nudges = bundle ? bundleWorthAdding(images.length, details.description) : worthAdding(images.length, details.description)
  // A bundle's price: what its items cost on their own, and the saving, as typed.
  const typedPrice = parseDollars(details.priceText)
  const costLine = bundle && allProducts ? priceLine(typedPrice, itemsCost(items.items, allProducts)) : null
  const inBundles = !bundle ? product.inBundles ?? [] : []
  // Until the shop's rates arrive (or if they don't), the product's own rate only.
  const taxChoices = productTaxChoices(settings ? settings.taxRates : null, details.taxRateId || null, product.taxRateId === (details.taxRateId || null) ? product.tax : null)
  const whoChoices = productWhoChoices(settings?.whoCanOrder ?? null)
  // The saved product's options: a photo can only show a value it has.
  const savedOptions = normalizeOptions(product).options
  const schoolGrades = settings && Array.isArray(settings.grades) ? settings.grades : null

  const statusButton =
    product.status === 'draft' ? (
      <Button onClick={() => void putOnSale()} loading={statusBusy} disabled={saving || (!dirty && !ready4sale)} className="w-full">
        {dirty ? 'Save and put on sale' : 'Put on sale'}
      </Button>
    ) : product.status === 'active' ? (
      <Button variant="secondary" onClick={askTakeOff} disabled={statusBusy || saving} className="w-full">Take off sale</Button>
    ) : (
      <Button variant="secondary" onClick={() => void restore()} loading={statusBusy} disabled={saving} className="w-full">Restore to drafts</Button>
    )

  return (
    <ShopPage width="max-w-6xl">
      <div data-shop-editor className={`flex flex-col gap-5 ${dirty || saving ? 'pb-20 lg:pb-0' : ''}`}>
        <Link href={LIST_HREF} className="inline-flex items-center gap-1.5 self-start text-sm text-slate-500 hover:text-cyan-600">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to products
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-full">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 break-words text-2xl font-bold text-slate-900">{product.name}</h1>
              {bundle && <BundleChip />}
              <StatusChip product={product} />
            </div>
            {product.status === 'draft' && <p className="mt-1 text-sm text-slate-500">{NOT_IN_SHOP_YET}</p>}
            {inBundles.length > 0 && (
              <p className="mt-1 text-sm text-slate-500">
                <GiftIcon className="mr-1 inline h-4 w-4 align-[-3px] text-amber-500" aria-hidden="true" />
                {inBundlesLabel(inBundles)}:{' '}
                {inBundles.map((b, i) => (
                  <React.Fragment key={b.productId}>
                    {i > 0 && ', '}
                    <Link href={productEditorHref(b.productId)} className="font-medium text-cyan-700 hover:underline">{b.name}</Link>
                  </React.Fragment>
                ))}
              </p>
            )}
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {product.status === 'active' && shopPath && (
              <>
                <ViewLink path={productShopPath(shopPath, product.productId)} label="View in shop" />
                <CopyButton text={absoluteUrl(productShopPath(shopPath, product.productId))} />
              </>
            )}
            <Button variant="secondary" onClick={() => void duplicate()} disabled={dirty || statusBusy} title={dirty ? 'Save your changes first: the copy is made from what’s saved.' : undefined}>
              <DocumentDuplicateIcon className="h-4 w-4" />Duplicate
            </Button>
            {product.status === 'archived' ? (
              <Button variant="secondary" onClick={() => void restore()} disabled={statusBusy}>
                <ArrowUturnLeftIcon className="h-4 w-4" />Restore to drafts
              </Button>
            ) : (
              <Button variant="secondary" onClick={askArchive} disabled={statusBusy}>
                <ArchiveBoxIcon className="h-4 w-4" />Archive
              </Button>
            )}
            <KebabMenu label={`More for ${product.name}`} items={moreItems} busy={statusBusy} />
          </div>
        </div>

        <ErrorBanner message={errors.general} />

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-5">
            {/* 1. Name and price */}
            <section className={`${shopCard} space-y-4 p-5`} aria-labelledby="sec-details">
              <h2 id="sec-details" className={sectionTitle}>1 · Name and price</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div className="sm:col-span-2 xl:col-span-1">
                <Field label="Name" htmlFor="product-name" required>
                  <input
                    id="product-name"
                    value={details.name}
                    onChange={(e) => edit('name', e.target.value)}
                    maxLength={PRODUCT_NAME_MAX}
                    aria-invalid={Boolean(fieldError('name'))}
                    className={`${inputClass} ${invalidClass(Boolean(fieldError('name')))}`}
                  />
                  <FieldError message={fieldError('name')} />
                </Field>
                </div>
                <Field
                  label="Price"
                  htmlFor="product-price"
                  hint={bundle ? 'The bundle’s own price, from $0.50 to $10,000. What its items cost doesn’t count inside it.' : `From $0.50 to $10,000. ${sizes.options.length >= 2 ? 'Each combination' : 'A size'} can have its own.`}
                >
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
                    <input
                      id="product-price"
                      value={details.priceText}
                      onChange={(e) => edit('priceText', e.target.value)}
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-invalid={Boolean(fieldError('priceText'))}
                      className={`${inputClass} pl-7 tabular-nums ${invalidClass(Boolean(fieldError('priceText')))}`}
                    />
                  </div>
                  <FieldError message={fieldError('priceText')} />
                  {costLine && (
                    <p className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-xs ${/Families save/.test(costLine) ? 'bg-amber-50 font-medium text-amber-900' : 'bg-slate-50 text-slate-600'}`} aria-live="polite">
                      {costLine}
                    </p>
                  )}
                </Field>
                <Field label="Staff price" htmlFor="product-staff-price" hint={!bundle && sizes.options.length > 0 ? 'Optional. What signed-in staff pay. A combination can have its own.' : 'Optional. What signed-in staff pay.'}>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-teal-500">$</span>
                    <input
                      id="product-staff-price"
                      value={details.staffPriceText}
                      onChange={(e) => edit('staffPriceText', e.target.value)}
                      inputMode="decimal"
                      placeholder="None"
                      aria-invalid={Boolean(fieldError('staffPriceText'))}
                      className={`${inputClass} pl-7 tabular-nums ${invalidClass(Boolean(fieldError('staffPriceText')))}`}
                    />
                  </div>
                  <FieldError message={fieldError('staffPriceText')} />
                </Field>
              </div>
              <Field label="Description · optional" htmlFor="product-description">
                <textarea
                  id="product-description"
                  rows={4}
                  value={details.description}
                  onChange={(e) => edit('description', e.target.value)}
                  maxLength={DESCRIPTION_MAX}
                  placeholder={bundle ? 'Who it’s for and what’s in it' : 'What it is, when it’s worn, how the sizes run'}
                  aria-invalid={Boolean(fieldError('description'))}
                  className={`${textareaClass} ${invalidClass(Boolean(fieldError('description')))}`}
                />
                {details.description.length > DESCRIPTION_MAX - 200 && (
                  <p className="mt-1 text-right text-xs text-slate-400">{details.description.length.toLocaleString()} / 2,000</p>
                )}
                <FieldError message={fieldError('description')} />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem]">
                <CategoryField
                  value={details.categoryId}
                  categories={categories}
                  error={fieldError('categoryId')}
                  onChange={(id) => edit('categoryId', id)}
                  onCategories={setCategories}
                />
                <Field
                  label="Tax"
                  htmlFor="product-tax"
                  hint={settings ? taxModeHint(settings.taxMode) : settingsFailed ? 'Your tax rates didn’t load, so only this product’s own rate is offered.' : undefined}
                >
                  <select
                    id="product-tax"
                    value={details.taxRateId}
                    onChange={(e) => edit('taxRateId', e.target.value)}
                    aria-invalid={Boolean(fieldError('taxRateId'))}
                    className={`${selectClass} ${invalidClass(Boolean(fieldError('taxRateId')))}`}
                  >
                    {taxChoices.map((c) => <option key={c.value || 'none'} value={c.value}>{c.label}</option>)}
                  </select>
                  <FieldError message={fieldError('taxRateId')} />
                </Field>
                <Field label="Most per order" htmlFor="product-most" hint="Stops one order emptying the shelf.">
                  <input
                    id="product-most"
                    value={details.maxPerOrderText}
                    onChange={(e) => edit('maxPerOrderText', e.target.value)}
                    inputMode="numeric"
                    aria-invalid={Boolean(fieldError('maxPerOrderText'))}
                    className={`${inputClass} !w-28 tabular-nums ${invalidClass(Boolean(fieldError('maxPerOrderText')))}`}
                  />
                  <FieldError message={fieldError('maxPerOrderText')} />
                </Field>
              </div>
              <WhoCanBuy
                details={details}
                edit={edit}
                whoChoices={whoChoices}
                schoolGrades={schoolGrades}
                shopSetting={settings?.whoCanOrder ?? null}
                fieldError={fieldError}
              />
            </section>

            {/* 2. Photos */}
            <section className={`${shopCard} space-y-3 border-cyan-200 p-5`} aria-labelledby="sec-photos">
              <h2 id="sec-photos" className={sectionTitle}>2 · Photos <span className="normal-case tracking-normal">· recommended</span></h2>
              <ProductPhotos productId={product.productId} images={images} options={savedOptions} onImages={setImages} onPendingChange={setUploadsPending} />
            </section>

            {bundle ? (
              /* 3. What's in it (a bundle has no options or stock of its own) */
              <section className={`${shopCard} space-y-3 border-amber-200 p-5`} aria-labelledby="sec-items">
                <h2 id="sec-items" className={sectionTitle}>3 · What’s in it</h2>
                <BundleItems
                  draft={items}
                  onChange={editItems}
                  bundleId={product.productId}
                  products={allProducts}
                  problem={itemProblem}
                  serverError={errors.items}
                  disabled={saving}
                  lowAt={lowMark(settings?.lowStockAt)}
                />
              </section>
            ) : (
              /* 3. Options and stock */
              <section className={`${shopCard} space-y-3 p-5`} aria-labelledby="sec-sizes">
                <h2 id="sec-sizes" className={sectionTitle}>3 · Options and stock</h2>
                <ProductOptions
                  draft={sizes}
                  onChange={editSizes}
                  problems={sizeProblems}
                  serverError={errors.sizes}
                  productPriceText={details.priceText}
                  productStaffText={details.staffPriceText}
                  disabled={saving}
                  lowAt={lowMark(settings?.lowStockAt)}
                />
              </section>
            )}

            {/* 4. When it can be ordered */}
            <section className={`${shopCard} space-y-4 p-5`} aria-labelledby="sec-window">
              <h2 id="sec-window" className={sectionTitle}>4 · When it can be ordered</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                <Field label="Order by · optional" htmlFor="product-order-by" hint="Ordering closes by itself after this day.">
                  <div className="flex items-center gap-2">
                    <input
                      id="product-order-by"
                      type="date"
                      value={details.orderBy}
                      onChange={(e) => edit('orderBy', e.target.value)}
                      aria-invalid={Boolean(fieldError('orderBy'))}
                      className={`${inputClass} ${invalidClass(Boolean(fieldError('orderBy')))}`}
                    />
                    {details.orderBy && (
                      <button type="button" onClick={() => edit('orderBy', '')} className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100">
                        No deadline
                      </button>
                    )}
                  </div>
                  <FieldError message={fieldError('orderBy')} />
                  {product.orderingClosed && product.orderBy && details.orderBy === product.orderBy && (
                    <p className="mt-1 text-xs font-medium text-amber-700">Ordering closed after {shortDate(product.orderBy)}.</p>
                  )}
                </Field>
                <Field label="Availability note · optional" htmlFor="product-note">
                  <input
                    id="product-note"
                    value={details.availabilityNote}
                    onChange={(e) => edit('availabilityNote', e.target.value)}
                    maxLength={AVAILABILITY_NOTE_MAX}
                    placeholder="e.g. Arrives the week of January 12"
                    aria-invalid={Boolean(fieldError('availabilityNote'))}
                    className={`${inputClass} ${invalidClass(Boolean(fieldError('availabilityNote')))}`}
                  />
                  <FieldError message={fieldError('availabilityNote')} />
                </Field>
              </div>
            </section>
          </div>

          {/* Before it can go on sale */}
          <aside className={`${shopCard} space-y-4 p-5 lg:sticky lg:top-24`} aria-labelledby="sec-ready">
            <h2 id="sec-ready" className={sectionTitle}>Before it can go on sale</h2>
            <ul className="space-y-2.5">
              {checklist.map((item) => (
                <ChecklistLine key={item.key} item={item} tone="need">
                  {item.key === 'payment' && !item.done && (
                    <>
                      {' '}
                      {canFinance ? <Link href="/finance/payments" className="font-medium text-cyan-700 hover:underline">Connect Stripe</Link> : 'Connect Stripe'}
                      , or allow paying at the office in <Link href={SETTINGS_HREF} className="font-medium text-cyan-700 hover:underline">Shop settings</Link>.
                    </>
                  )}
                </ChecklistLine>
              ))}
            </ul>
            {dirty && <p className="text-xs text-slate-500">This is what’s saved. Save to check your changes.</p>}
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <h3 className={sectionTitle}>Worth adding</h3>
              <ul className="space-y-2.5">
                {nudges.map((item) => <ChecklistLine key={item.key} item={item} tone="nice" />)}
              </ul>
            </div>
            <p className={`rounded-xl border px-3 py-2.5 text-xs ${product.status === 'active' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
              {product.status === 'active'
                ? 'On sale. Families can order it once your shop opens.'
                : product.status === 'archived'
                  ? 'Archived. Past orders keep it; restore it to drafts to sell it again.'
                  : 'Saved as a draft. Only staff can see it until you put it on sale.'}
            </p>
            <div className="hidden flex-col gap-2 lg:flex">
              {/* A draft's main step is Put on sale; otherwise Save is. */}
              <Button variant={dirty && product.status !== 'draft' ? 'primary' : 'secondary'} onClick={() => void save()} loading={saving} disabled={!dirty}>
                {dirty ? (product.status === 'draft' ? 'Save draft' : 'Save') : <><CheckIcon className="h-4 w-4" />Saved</>}
              </Button>
              {statusButton}
              {product.status === 'draft' && !dirty && !ready4sale && <p className="text-center text-xs text-slate-500">Fix what’s left above first.</p>}
            </div>
            <div className="lg:hidden">{statusButton}</div>
          </aside>
        </div>
      </div>

      {/* Phones and tablets: Save stays in reach while there is something to save. */}
      {(dirty || saving) && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden">
          <span className="text-sm text-slate-600">{saving ? 'Saving…' : 'Unsaved changes'}</span>
          <Button onClick={() => void save()} loading={saving}>Save</Button>
        </div>
      )}

      <ConfirmActionModal request={confirm} onClose={() => setConfirm(null)} />
      <LeaveConfirmModal
        target={guard.target}
        onStay={guard.stay}
        onLeave={guard.leave}
        message={
          uploadsPending > 0 && !dirty
            ? 'Photos are still uploading. If you leave now, the ones not finished are lost.'
            : 'Your changes to this product aren’t saved yet. If you leave now, they’re lost.'
        }
      />
    </ShopPage>
  )
}

function ChecklistLine({ item, tone, children }: { item: ChecklistItem; tone: 'need' | 'nice'; children?: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-sm">
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
          item.done ? 'border-emerald-600 bg-emerald-600 text-white' : tone === 'need' ? 'border-rose-500 bg-white' : 'border-slate-300 bg-white'
        }`}
      >
        {item.done && <CheckIcon className="h-2.5 w-2.5" strokeWidth={3} />}
      </span>
      <span className={item.done ? 'text-slate-600' : 'text-slate-800'}>
        <span className="sr-only">{item.done ? 'Done: ' : tone === 'need' ? 'Still needed: ' : 'Suggested: '}</span>
        <span className={!item.done && tone === 'need' ? 'font-medium' : ''}>{item.label}</span>
        {children ?? (item.detail && !item.done ? <span className="text-slate-600"> {item.detail}</span> : null)}
      </span>
    </li>
  )
}

/** The category picker, with "New category…" made right here. */
function CategoryField({
  value,
  categories,
  error,
  onChange,
  onCategories,
}: {
  value: string
  categories: ShopCategory[] | null
  error: string | null
  onChange: (categoryId: string) => void
  onCategories: (list: ShopCategory[]) => void
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const add = async () => {
    const p = categoryNameProblem(name, categories ?? [])
    if (p) return setProblem(p)
    setBusy(true)
    setProblem(null)
    try {
      const res = await createShopCategory(name.trim())
      onCategories(res.data)
      const made = findCategoryByName(res.data, name)
      if (made) onChange(made.categoryId)
      setAdding(false)
      setName('')
    } catch (err) {
      setProblem(errorMessage(err, 'Could not add the category'))
    } finally {
      setBusy(false)
    }
  }

  if (adding) {
    return (
      <Field label="New category" htmlFor="product-new-category">
        <div className="flex gap-2">
          <input
            id="product-new-category"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); void add() }
              if (e.key === 'Escape') { e.preventDefault(); setAdding(false) }
            }}
            maxLength={CATEGORY_NAME_MAX}
            autoFocus
            placeholder="Uniforms"
            aria-invalid={Boolean(problem)}
            className={`${inputClass} ${invalidClass(Boolean(problem))}`}
          />
          <Button type="button" onClick={() => void add()} loading={busy} className="shrink-0"><PlusIcon className="h-4 w-4" />Add</Button>
          <Button type="button" variant="secondary" onClick={() => { setAdding(false); setProblem(null) }} disabled={busy} className="shrink-0">Cancel</Button>
        </div>
        <FieldError message={problem} />
      </Field>
    )
  }

  return (
    <Field label="Category · optional" htmlFor="product-category">
      <select
        id="product-category"
        value={value}
        onChange={(e) => (e.target.value === NEW_CATEGORY ? setAdding(true) : onChange(e.target.value))}
        aria-invalid={Boolean(error)}
        className={`${selectClass} ${invalidClass(Boolean(error))}`}
      >
        <option value="">None</option>
        {(categories ?? []).map((c) => <option key={c.categoryId} value={c.categoryId}>{c.name}</option>)}
        {/* The product's own category, should the list not have loaded. */}
        {value && categories !== null && !categories.some((c) => c.categoryId === value) && <option value={value}>This product’s category</option>}
        <option value={NEW_CATEGORY}>New category…</option>
      </select>
      <FieldError message={error} />
    </Field>
  )
}

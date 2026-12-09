'use client'

// Shop → Discount codes (slice 8, /admin-panel/shop/discounts): the school's
// codes, newest first. Each row has the code in a chip that copies it, what
// it takes off, its state as a chip, its limits, and how many times it was
// used ("Used on 4 orders" opens those orders, each a link). The switch turns
// a code off or on at once; Edit opens the same short dialog as New code;
// Delete is there only for a code never used. The shop's link is at the top
// (View shop, Copy shop link), to share with a code.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { PencilSquareIcon, PlusIcon, ReceiptPercentIcon, TagIcon, TrashIcon } from '@heroicons/react/24/outline'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import EmptyState from '@/components/ui/EmptyState'
import { Button } from '@/components/shared/modalKit'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { errorMessage } from '@/components/finance/format'
import { can } from '@/lib/permissions'
import { CODE_USED, canDeleteCode, codeLimitsLine, codeStateChip, toggledMessage, usesLabel } from '@/lib/shopDiscounts'
import { isApiError } from '@/services/apiClient'
import { deleteDiscountCode, getShopSettings, listDiscountCodes, listShopProducts, updateDiscountCode } from '@/services/shopService'
import type { DiscountCode, ShopProduct } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { CopyButton, CopyChip, ViewLink, absoluteUrl } from '../CopyLink'
import { Chip, ShopPage, SmallSpinner, shopCard } from '../shopUi'
import DiscountCodeModal from './DiscountCodeModal'
import DiscountOrdersModal from './DiscountOrdersModal'
import { Placeholder } from '../orders/ordersUi'

const SETTINGS_HREF = '/admin-panel/shop/settings'

type Dialog = null | { kind: 'edit'; code: DiscountCode | null } | { kind: 'orders'; code: DiscountCode }

export default function ShopDiscounts() {
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const ready = !!user.id && can(user, 'shop')

  const [codes, setCodes] = useState<DiscountCode[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [products, setProducts] = useState<ShopProduct[] | null>(null)
  const [shopPath, setShopPath] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // Codes being turned on or off: the switch moves at once, the chip follows the answer.
  const [switching, setSwitching] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!ready) return
    let live = true
    listDiscountCodes()
      .then((res) => { if (live) { setCodes(res.data.codes); setError(null) } })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load your codes')) })
    return () => { live = false }
  }, [ready, tick])

  useEffect(() => {
    if (!ready) return
    let live = true
    // The products to choose from, and the shop's link (both can wait; the list doesn't need them).
    listShopProducts()
      .then((res) => {
        if (!live) return
        setProducts(res.data.products)
        if (res.data.shop?.path) setShopPath(res.data.shop.path)
      })
      .catch(() => { if (live) setProducts([]) })
    getShopSettings()
      .then((res) => { if (live && res.data.shopPath) setShopPath(res.data.shopPath) })
      .catch(() => undefined)
    return () => { live = false }
  }, [ready])

  const replace = (next: DiscountCode) => setCodes((list) => (list ? list.map((c) => (c.codeId === next.codeId ? next : c)) : list))

  const saved = (code: DiscountCode, created: boolean) => {
    setCodes((list) => (created ? [code, ...(list ?? [])] : (list ?? []).map((c) => (c.codeId === code.codeId ? code : c))))
    setDialog(null)
    notify(created ? `${code.code} is ready. Families can use it at checkout.` : `${code.code} saved`, 'success')
  }

  const toggle = async (code: DiscountCode) => {
    if (switching[code.codeId] !== undefined) return
    const active = !code.active
    setSwitching((s) => ({ ...s, [code.codeId]: active }))
    try {
      const res = await updateDiscountCode(code.codeId, { active })
      replace(res.data)
      notify(toggledMessage(res.data.code, res.data.active), 'success')
    } catch (err) {
      notify(errorMessage(err, 'That didn’t save. Try again.'), 'error')
    } finally {
      setSwitching((s) => {
        const next = { ...s }
        delete next[code.codeId]
        return next
      })
    }
  }

  const askDelete = (code: DiscountCode) =>
    setConfirm({
      title: `Delete ${code.code}?`,
      icon: TrashIcon,
      tone: 'danger',
      message: 'It was never used, so it can be deleted. Families who type it are told it isn’t a code. This can’t be undone.',
      confirmLabel: 'Delete code',
      onConfirm: async () => {
        try {
          await deleteDiscountCode(code.codeId)
        } catch (err) {
          // Used since the list loaded: it can only be turned off now.
          if (isApiError(err) && err.code === 'USED') setTick((t) => t + 1)
          throw err
        }
        setCodes((list) => (list ?? []).filter((c) => c.codeId !== code.codeId))
        notify(`${code.code} deleted`, 'success')
      },
    })

  const header = (
    <>
      <AdminBackLink className="-mb-2 self-start" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ReceiptPercentIcon className="h-7 w-7 text-cyan-500" aria-hidden="true" />
            Discount codes
          </h1>
          <p className="mt-1 text-slate-500">
            Codes families type at checkout for money off. The sibling price is in <Link href={SETTINGS_HREF} className="font-medium text-cyan-700 hover:underline">Shop settings</Link>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap">
          {shopPath && (
            <>
              <ViewLink path={shopPath} className="min-h-11 sm:min-h-0" />
              <CopyButton text={absoluteUrl(shopPath)} label="Copy shop link" className="min-h-11 sm:min-h-0" />
            </>
          )}
          {/* The one main step: first on a phone, last (on the right) on a big screen. */}
          <Button onClick={() => setDialog({ kind: 'edit', code: null })} className="order-first min-h-11 w-full sm:order-none sm:min-h-0 sm:w-auto">
            <PlusIcon className="h-4 w-4" aria-hidden="true" />New code
          </Button>
        </div>
      </div>
    </>
  )

  const body = () => {
    if (error && !codes) {
      return (
        <div className={`${shopCard} p-6`}>
          <p role="alert" className="text-sm text-rose-600">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => setTick((t) => t + 1)}>Try again</Button>
        </div>
      )
    }
    if (!codes) {
      return (
        <div className={`${shopCard} divide-y divide-slate-100`} aria-busy="true" aria-label="Loading your codes">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-4 p-4"><Placeholder className="h-8 w-28 rounded-lg" /><div className="flex-1 space-y-2"><Placeholder className="h-4 w-56 max-w-full" /><Placeholder className="h-3 w-32" /></div><Placeholder className="h-6 w-12 rounded-full" /></div>
          ))}
        </div>
      )
    }
    if (codes.length === 0) {
      return (
        <div className={shopCard}>
          <EmptyState
            icon={TagIcon}
            className="py-14"
            title="No codes yet"
            description="Make one for a welcome week, the fall fair or a thank-you to volunteers. Families type it at checkout."
            action={<Button onClick={() => setDialog({ kind: 'edit', code: null })}><PlusIcon className="h-4 w-4" aria-hidden="true" />New code</Button>}
          />
        </div>
      )
    }
    return (
      <ul className={`${shopCard} divide-y divide-slate-100`}>
        {codes.map((c) => (
          <CodeRow
            key={c.codeId}
            code={c}
            switching={switching[c.codeId]}
            onToggle={() => void toggle(c)}
            onEdit={() => setDialog({ kind: 'edit', code: c })}
            onOrders={() => setDialog({ kind: 'orders', code: c })}
            onDelete={() => askDelete(c)}
          />
        ))}
      </ul>
    )
  }

  return (
    <ShopPage width="max-w-5xl">
      {header}
      {!ready && !user.id ? <div className={shopCard}><SmallSpinner /></div> : body()}

      <DiscountCodeModal
        open={dialog?.kind === 'edit'}
        code={dialog?.kind === 'edit' ? dialog.code : null}
        codes={codes ?? []}
        products={products}
        onClose={() => setDialog(null)}
        onSaved={saved}
      />
      <DiscountOrdersModal code={dialog?.kind === 'orders' ? dialog.code : null} onClose={() => setDialog(null)} />
      <ConfirmActionModal request={confirm} onClose={() => setConfirm(null)} />
    </ShopPage>
  )
}

/** One code: its chip, what it takes off and its limits, its state, how often used, and its actions. */
function CodeRow({ code, switching, onToggle, onEdit, onOrders, onDelete }: {
  code: DiscountCode
  /** While it is being turned on (true) or off (false). */
  switching: boolean | undefined
  onToggle: () => void
  onEdit: () => void
  onOrders: () => void
  onDelete: () => void
}) {
  const chip = codeStateChip(code)
  const limits = codeLimitsLine(code)
  const on = switching ?? code.active
  const used = (
    code.uses > 0 ? (
      <button type="button" onClick={onOrders} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg text-sm font-medium text-cyan-700 underline-offset-2 hover:text-cyan-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:min-h-0">
        {usesLabel(code.uses)}
      </button>
    ) : (
      <span className="text-sm text-slate-500">{usesLabel(0)}</span>
    )
  )
  return (
    <li className={`flex flex-col gap-3 p-4 transition-colors duration-150 motion-reduce:transition-none sm:flex-row sm:items-center sm:gap-4 ${on ? '' : 'bg-slate-50/60'}`}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <CopyChip text={code.code} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${on ? 'text-slate-900' : 'text-slate-500'}`}>{code.summary}</p>
          {limits && <p className="text-xs text-slate-500">{limits}</p>}
          {code.note && <p className="mt-0.5 truncate text-xs italic text-slate-400" title={code.note}>{code.note}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 sm:hidden">
            <Chip label={chip.label} tone={chip.tone} />
            {used}
          </div>
        </div>
      </div>
      <div className="hidden w-32 shrink-0 sm:block"><Chip label={chip.label} tone={chip.tone} /></div>
      <div className="hidden w-32 shrink-0 sm:block">{used}</div>
      <div className="flex shrink-0 items-center justify-between gap-1 border-t border-slate-100 pt-2 sm:border-0 sm:pt-0">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 pr-2 text-sm text-slate-600 sm:min-h-0">
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={`${code.code} turned on`}
            disabled={switching !== undefined}
            onClick={onToggle}
            className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 disabled:cursor-wait motion-reduce:transition-none ${on ? 'bg-teal-500' : 'bg-slate-300'}`}
          >
            <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none ${on ? 'translate-x-5' : 'translate-x-1'}`} />
          </button>
          <span className="sm:sr-only">{on ? 'On' : 'Off'}</span>
        </label>
        <span className="flex items-center">
          <button type="button" onClick={onEdit} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-600 hover:bg-cyan-50 hover:text-cyan-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:min-h-9" aria-label={`Edit ${code.code}`}>
            <PencilSquareIcon className="h-4 w-4" aria-hidden="true" /><span>Edit</span>
          </button>
          {canDeleteCode(code) ? (
            <button type="button" onClick={onDelete} className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 sm:h-9 sm:w-9" aria-label={`Delete ${code.code}`} title="Delete">
              <TrashIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <span className="inline-flex h-11 w-11 items-center justify-center text-slate-200 sm:h-9 sm:w-9" title={CODE_USED} aria-hidden="true">
              <TrashIcon className="h-4 w-4" />
            </span>
          )}
        </span>
      </div>
    </li>
  )
}

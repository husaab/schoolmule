'use client'

// Shop → Orders → New order (slice 5): selling at the counter, to someone
// standing in front of the office. One screen, no steps: the products with
// their sizes as buttons on one side; on the other, the order being built
// (steppers, remove, the totals from the counter quote), who it's for, how
// it's handed over, how it's paid, a note and Place order. On a phone the
// total and Place order stay in a bar at the bottom.
//
// The server prices it again by the counter's rules (open or closed, any
// order-by date, no most-per-order); stock still counts. A refusal that
// carries a fresh quote shows it in place to confirm. One clientKey per
// attempt, a new one once anything in the order changes. Placed, it opens the
// order; for "card on their phone", with the QR code and link in front.
// A bundle (slice 7) is chosen item by item in the picker; in the order it is
// one line with its items under it.
//
// Slice 8: under the order's lines, a code box (the server says whether it
// applies, in its words) and a "Staff price" tick for a staff member
// standing there. Each line shows what came off it, and the totals a
// Discounts line. No free-hand discounts.

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeftIcon,
  BanknotesIcon,
  DevicePhoneMobileIcon,
  ExclamationTriangleIcon,
  GiftIcon,
  PencilSquareIcon,
  ShoppingBagIcon,
  UserIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { Button, Field, inputClass, textareaClass } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { centsToInput, formatCents } from '@/lib/paymentField'
import { can } from '@/lib/permissions'
import { lowMark } from '@/lib/shop'
import { cartKeysFor, itemKey as itemKeyOf, lineTitle, newClientKey, quoteFix, removeCartLine } from '@/lib/shopCart'
import { partLabel, quoteParts } from '@/lib/shopBundles'
import { codeToSend } from '@/lib/shopDiscounts'
import {
  HANDOVER_CHOICES,
  ORDER_FULL,
  addBundle,
  addOne,
  attemptSignature,
  bundleLineMax,
  counterErrorPlace,
  counterOrderBody,
  counterProblems,
  counterProducts,
  isPaidNow,
  itemCount,
  newCounterDraft,
  orderIsFull,
  partPaymentLine,
  payChoices,
  placeLabel,
  placedMessage,
  removeLine,
  setLineQuantityAt,
  setQuantity,
  sizeIndex,
  type CounterDraft,
  type CounterField,
  type CounterItem,
  type CounterProduct,
  type CounterSize,
} from '@/lib/shopCounter'
import { ORDERS_PATH, PAYMENTS_UNAVAILABLE, PAYMENT_NOTE_MAX, OFFICE_NOTE_MAX, orderHref, orderPayHref } from '@/lib/shopOrders'
import { isApiError } from '@/services/apiClient'
import { quoteFromError } from '@/services/shopPublicService'
import { getShopSettings, listShopProducts } from '@/services/shopService'
import { placeCounterOrder, quoteCounterOrder } from '@/services/shopOrdersService'
import type { BundleChoice, ShopSettings } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useShopOrdersStore } from '@/store/useShopOrdersStore'
import { useUserStore } from '@/store/useUserStore'
import { useRememberedHref } from '@/hooks/useFilterParams'
import { LeaveConfirmModal, useLeaveGuard } from '../LeaveGuard'
import { ErrorBanner, FieldError, ProductThumb, ShopPage, invalidClass, shopCard } from '../shopUi'
import { QuantityStepper, Totals, PhoneActionBar, ButtonSpinner, Placeholder, primaryButton } from '../storefront/storefrontUi'
import { CodeBox, LineOffNote, LinePrice } from '../storefront/discountParts'
import CounterPicker from './CounterPicker'
import CounterWho from './CounterWho'
import { useCounterQuote } from './useCounterQuote'

const option = (on: boolean, off = false) =>
  `relative flex min-h-12 cursor-pointer flex-col justify-center rounded-xl border px-3 py-2 text-left text-sm transition-colors duration-150 motion-reduce:transition-none ${
    off
      ? 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50 text-slate-400'
      : on
        ? 'border-cyan-400 bg-cyan-50 text-cyan-900 ring-1 ring-cyan-400'
        : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-300'
  }`

function Section({ title, icon: Icon, children, id }: { title: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; children: React.ReactNode; id: string }) {
  return (
    <section className="space-y-3 border-t border-slate-100 px-4 py-4 sm:px-5" aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Icon className="h-5 w-5 text-cyan-500" aria-hidden="true" />
        {title}
      </h2>
      {children}
    </section>
  )
}

export default function CounterOrderScreen() {
  const router = useRouter()
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const loadSummary = useShopOrdersStore((s) => s.load)
  const lowAt = lowMark(useShopOrdersStore((s) => s.lowStockAt))
  const ready = !!user.id && can(user, 'shop')
  const backHref = useRememberedHref(ORDERS_PATH)

  const [products, setProducts] = useState<CounterProduct[] | null>(null)
  const [settings, setSettings] = useState<ShopSettings | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const [items, setItems] = useState<CounterItem[]>([])
  const [draft, setDraft] = useState<CounterDraft>(newCounterDraft)
  const [noteOpen, setNoteOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<Partial<Record<CounterField, string>>>({})
  const [refusal, setRefusal] = useState<{ message: string; confirm?: boolean } | null>(null)
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState(false)
  // Found out on a refusal: the school can't take cards just now.
  const [cardsOff, setCardsOff] = useState(false)
  // Slice 8: a code typed at the counter, and "Staff price" for a staff member standing there.
  const [code, setCode] = useState<string | null>(null)
  const [staffPrice, setStaffPrice] = useState(false)
  const attempt = useRef<{ sig: string; key: string } | null>(null)

  useEffect(() => {
    if (!ready) return
    let live = true
    Promise.all([listShopProducts(), getShopSettings()])
      .then(([p, s]) => {
        if (!live) return
        setProducts(counterProducts(p.data.products))
        setSettings(s.data)
        setLoadError(null)
      })
      .catch((err) => { if (live) setLoadError(errorMessage(err, 'Could not load the shop')) })
    return () => { live = false }
  }, [ready, tick])

  // The school's low mark, for the stock beside each size.
  useEffect(() => { if (ready) void loadSummary() }, [ready, loadSummary])

  const { quote, confirmed, pending, error: quoteError, retry, accept } = useCounterQuote(items, products, settings?.taxMode ?? 'added', { code, staffPrice })
  const guard = useLeaveGuard(items.length > 0 && !placed)

  const index = sizeIndex(products ?? [])
  const lineKeys = cartKeysFor(items, quote.lines)
  const total = quote.totalCents
  const canTakeCards = Boolean(settings?.canTakeCards) && !cardsOff
  const problems = counterProblems(draft, { lineCount: items.length, totalCents: total, canTakeCards })
  const errorFor = (f: CounterField): string | null => (tried ? problems[f] : null) ?? serverErrors[f] ?? null
  const quoteProblems = quote.lines.filter((l) => l.problem).length
  const full = orderIsFull(items, '')

  const change = (next: CounterDraft) => {
    setDraft(next)
    if (Object.keys(serverErrors).length) setServerErrors({})
  }
  const changeItems = (next: CounterItem[]) => {
    setItems(next)
    if (refusal && !refusal.confirm) setRefusal(null)
  }

  const add = (size: CounterSize) => {
    if (orderIsFull(items, size.variantId)) return notify(ORDER_FULL, 'error')
    changeItems(addOne(items, size))
  }

  const addBundleLine = (bundle: CounterProduct, choices: BundleChoice[]) => {
    const own = bundle.sizes[0]
    if (!own) return
    if (orderIsFull(items, own.variantId, undefined, choices)) return notify(ORDER_FULL, 'error')
    changeItems(addBundle(items, bundle, choices, products ?? []))
  }

  const reveal = () =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('[data-counter] [aria-invalid="true"], [data-counter] [role="alert"]')
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.focus({ preventScroll: true })
    })

  const place = async () => {
    if (placing || placed) return
    setTried(true)
    setServerErrors({})
    if (Object.keys(problems).length > 0) {
      reveal()
      return
    }
    const sent = items
    setPlacing(true)
    setRefusal(null)
    // Pressed before the quote for this very order arrived: ask for it first (a moment), so the total sent is the server's.
    let priced = quote
    let pricedNow = confirmed
    if (!confirmed) {
      try {
        priced = (await quoteCounterOrder(sent, { code, staffPrice })).data
        pricedNow = true
        accept(priced, sent)
      } catch (err) {
        setPlacing(false)
        setRefusal({ message: errorMessage(err, 'Couldn’t check the order. Try again.') })
        return
      }
    }
    if (!priced.canOrder) {
      setPlacing(false)
      reveal()
      return
    }
    const body = counterOrderBody(draft, sent, { clientKey: '', expectedTotalCents: priced.totalCents, code: codeToSend(priced, pricedNow), staffPrice })
    const sig = attemptSignature(body)
    if (!attempt.current || attempt.current.sig !== sig) attempt.current = { sig, key: newClientKey() }
    body.clientKey = attempt.current.key
    try {
      const res = await placeCounterOrder(body)
      setPlaced(true)
      notify(placedMessage(res.data, draft), 'success')
      void loadSummary(true)
      router.push(draft.pay === 'card_link' ? orderPayHref(res.data.orderId) : orderHref(res.data.orderId))
    } catch (err) {
      setPlacing(false)
      const fresh = quoteFromError(err)
      if (fresh) {
        accept(fresh, sent)
        setRefusal({ message: err instanceof Error ? err.message : 'Something in the order changed.', confirm: true })
        reveal()
        return
      }
      if (!isApiError(err)) {
        setRefusal({ message: 'Couldn’t reach SchoolMule, so nothing was placed. Try again.' })
        return
      }
      if (err.code === 'PAYMENTS_UNAVAILABLE') {
        setCardsOff(true)
        setServerErrors({ pay: err.message || PAYMENTS_UNAVAILABLE })
        reveal()
      } else if (err.code === 'TOO_MUCH') {
        setServerErrors({ amount: err.message })
        reveal()
      } else if (err.status === 400) {
        const where = counterErrorPlace(err.message)
        if (where) {
          setServerErrors({ [where]: err.message })
          reveal()
        } else setRefusal({ message: err.message })
      } else {
        setRefusal({ message: err.message })
      }
    }
  }

  const header = (
    <div>
      <Link href={backHref} className="mb-2 inline-flex items-center gap-1.5 rounded text-sm font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
        <ArrowLeftIcon className="h-4 w-4" /> Orders
      </Link>
      <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
        <ShoppingBagIcon className="h-7 w-7 text-cyan-500" aria-hidden="true" />
        New order
      </h1>
      <p className="mt-1 text-slate-500">Selling at the counter. Tap a size to add it, say who it’s for, take payment.</p>
    </div>
  )

  if (loadError && !products) {
    return (
      <ShopPage>
        {header}
        <div className={`${shopCard} p-6`}>
          <p role="alert" className="text-sm text-rose-600">{loadError}</p>
          <Button variant="secondary" className="mt-3 min-h-11" onClick={() => setTick((t) => t + 1)}>Try again</Button>
        </div>
      </ShopPage>
    )
  }

  const pays = payChoices(settings?.holdDays ?? 7)
  const part = partPaymentLine(draft, total)
  // While a code is being checked, the total isn't known yet: no amount on the button.
  const label = refusal?.confirm ? 'Confirm and place order' : pending ? 'Place order' : placeLabel(draft, total)
  const count = itemCount(items)
  const why = items.length === 0 ? null : quoteProblems > 0 ? 'Fix what’s marked in the order first.' : null

  const placeButton = (className = '') => (
    <button type="button" onClick={() => void place()} disabled={placing || placed || items.length === 0 || quoteProblems > 0} className={`${primaryButton} min-h-12 w-full text-base ${className}`}>
      {placing ? <><ButtonSpinner />Placing the order…</> : label}
    </button>
  )

  const ticket = (
    <div>
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
        <h2 className="text-base font-semibold text-slate-900">The order</h2>
        {count > 0 && <span className="text-sm text-slate-500">{count === 1 ? '1 item' : `${count} items`}</span>}
      </div>
      {items.length === 0 ? (
        <div className="mx-4 mb-4 rounded-xl border-2 border-dashed border-slate-200 px-4 py-8 text-center sm:mx-5">
          <p className="text-sm font-medium text-slate-700">Nothing in it yet</p>
          <p className="mt-0.5 text-sm text-slate-500">Tap a size to add it.</p>
          {tried && problems.items && <p role="alert" className="mt-2 text-sm font-medium text-rose-600">{problems.items}</p>}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {quote.lines.map((line, n) => {
              const key = lineKeys[n]
              const known = index.get(line.variantId)
              const fix = quoteFix(line)
              const name = lineTitle(line.name, line.sizeLabel)
              const parts = quoteParts(line)
              // A bundle's line: its items' stock decides how many more.
              const ordered = items.find((i) => itemKeyOf(i) === key)
              const bundleMax = known && known.product.kind === 'bundle' && ordered ? bundleLineMax(ordered, known.product, items, products ?? []) : null
              const max = bundleMax ?? (known ? Math.max(line.quantity, Math.min(known.size.stockQty ?? 99, 99)) : line.quantity)
              const setTo = (q: number) => (bundleMax !== null ? setLineQuantityAt(items, key, q, bundleMax) : known ? setQuantity(items, known.size, q) : items)
              const remove = () => (parts.length > 0 ? removeCartLine(items, key) : removeLine(items, line.variantId))
              return (
                <li key={key} className={`px-4 py-3 sm:px-5 ${line.problem ? 'bg-amber-50/50' : ''}`}>
                  <div className="flex items-start gap-3">
                    <ProductThumb url={line.thumbUrl ?? known?.product.thumbUrl} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium leading-snug text-slate-900">
                            {line.name}
                            {line.sizeLabel && <span className="block text-xs font-normal text-slate-500">{line.sizeLabel}</span>}
                          </p>
                          {!line.problem && <LineOffNote line={line} />}
                          {parts.length > 0 && (
                            <ul className="mt-1 space-y-0.5 border-l-2 border-amber-200 pl-2.5" aria-label={`In ${line.name}`}>
                              {parts.map((part) => (
                                <li key={part.itemId} className={`text-xs ${part.problem ? 'font-medium text-amber-800' : 'text-slate-600'}`}>
                                  {partLabel(part, line.quantity)}
                                  {part.problem && part.problem !== line.problem?.message && <span className="block font-normal text-amber-900">{part.problem}</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <LinePrice line={line} />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <QuantityStepper
                          compact
                          name={name}
                          value={line.quantity}
                          min={1}
                          max={max}
                          disabled={placing}
                          onChange={(q) => changeItems(setTo(q))}
                        />
                        <span className="flex items-center gap-1">
                          {line.quantity > 1 && <span className="text-xs tabular-nums text-slate-500">{formatCents(line.unitPriceCents)} each</span>}
                          <button type="button" onClick={() => changeItems(remove())} disabled={placing} aria-label={`Remove ${name}`} className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed sm:h-9 sm:w-9">
                            <XMarkIcon className="h-5 w-5" />
                          </button>
                        </span>
                      </div>
                      {line.problem && (
                        <p role="alert" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-amber-900">
                          <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                          <span>{line.problem.message}</span>
                          {fix && (
                            <button
                              type="button"
                              onClick={() => changeItems(fix.kind === 'lower' && known ? setTo(fix.quantity) : remove())}
                              className="cursor-pointer font-semibold text-cyan-700 underline underline-offset-2"
                            >
                              {fix.label}
                            </button>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="flex flex-col items-start gap-1 border-t border-slate-100 px-4 py-3 sm:px-5">
            <div className="w-full min-w-0">
              <CodeBox kept={code} result={quote.code} confirmed={confirmed} onApply={(c) => { setCode(c); setRefusal(null) }} onRemove={() => { setCode(null); setRefusal(null) }} disabled={placing} />
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700 sm:min-h-9">
              <input type="checkbox" checked={staffPrice} onChange={(e) => { setStaffPrice(e.target.checked); setRefusal(null) }} disabled={placing} className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500" />
              <span><span className="font-medium">Staff price</span> <span className="text-slate-500">· a staff member buying</span></span>
            </label>
          </div>
          <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
            <Totals quote={quote} updating={!confirmed} pending={pending} expectDiscount={Boolean(code)} />
            {quoteError && (
              <p role="alert" className="mt-2 text-sm text-rose-700">
                {quoteError} <button type="button" className="font-medium underline" onClick={retry}>Try again</button>
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )

  const paidNow = isPaidNow(draft.pay)

  return (
    <ShopPage>
      {header}

      <div data-counter className="grid grid-cols-1 items-start gap-5 pb-28 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pb-0">
        <CounterPicker products={products} items={items} lowAt={lowAt} full={full} onAdd={add} onAddBundle={addBundleLine} />

        {/* Not overflow-hidden: Place order sticks to the bottom of the window from lg up. */}
        <form onSubmit={(e) => { e.preventDefault(); void place() }} noValidate className={shopCard} aria-label="The order">
          {ticket}

          <Section title="Who it’s for" icon={UserIcon} id="counter-who">
            <CounterWho draft={draft} onChange={change} errorFor={errorFor} disabled={placing} />
          </Section>

          <Section title="How they get it" icon={GiftIcon} id="counter-handover">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="How they get it">
              {HANDOVER_CHOICES.map((c) => {
                const off = c.value === 'send_home' && draft.who !== 'student'
                const on = draft.handover === c.value
                return (
                  <label key={c.value} className={option(on, off)}>
                    <input type="radio" name="counter-handover" className="sr-only" checked={on} disabled={off || placing} onChange={() => change({ ...draft, handover: c.value })} />
                    <span className="font-semibold">{c.label}</span>
                    <span className={`text-xs ${off ? '' : 'text-slate-500'}`}>{off ? 'Only for a student.' : c.hint}</span>
                  </label>
                )
              })}
            </div>
            <FieldError message={errorFor('handover')} />
          </Section>

          <Section title="How they pay" icon={BanknotesIcon} id="counter-pay">
            <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="How they pay">
              {pays.map((c) => {
                const off = c.value === 'card_link' && !canTakeCards
                const on = draft.pay === c.value
                const wide = c.value === 'card_link' || c.value === 'later'
                return (
                  <label key={c.value} className={`${option(on, off)} ${wide ? 'col-span-3' : 'col-span-2'} items-center text-center`}>
                    <input type="radio" name="counter-pay" className="sr-only" checked={on} disabled={off || placing} onChange={() => change({ ...draft, pay: c.value })} />
                    <span className="flex items-center gap-1.5 font-semibold">
                      {c.value === 'card_link' && <DevicePhoneMobileIcon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      {c.label}
                    </span>
                  </label>
                )
              })}
            </div>
            <FieldError message={errorFor('pay')} />

            {paidNow ? (
              <div className="space-y-3 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Amount received" htmlFor="counter-amount">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">$</span>
                      <input
                        id="counter-amount"
                        value={draft.amountText ?? (items.length ? centsToInput(total) : '')}
                        onChange={(e) => change({ ...draft, amountText: e.target.value })}
                        inputMode="decimal"
                        disabled={placing || items.length === 0}
                        aria-invalid={Boolean(errorFor('amount'))}
                        className={`${inputClass} h-11 !w-36 bg-white pl-7 tabular-nums ${invalidClass(Boolean(errorFor('amount')))}`}
                      />
                    </div>
                  </Field>
                  {draft.amountText !== null && items.length > 0 && (
                    <button type="button" onClick={() => change({ ...draft, amountText: null })} className="mb-1 min-h-11 cursor-pointer rounded-lg px-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50 sm:min-h-9">
                      The whole {formatCents(total)}
                    </button>
                  )}
                </div>
                <FieldError message={errorFor('amount')} />
                {part && <p className="text-sm font-medium text-amber-800">{part}</p>}
                <Field label="Note · optional" htmlFor="counter-pay-note">
                  <input
                    id="counter-pay-note"
                    value={draft.payNote}
                    onChange={(e) => change({ ...draft, payNote: e.target.value })}
                    maxLength={PAYMENT_NOTE_MAX}
                    placeholder={draft.pay === 'cheque' ? 'e.g. Cheque 1043' : ''}
                    disabled={placing}
                    className={`${inputClass} h-11 bg-white`}
                  />
                </Field>
              </div>
            ) : draft.pay === 'card_link' ? (
              <p className="rounded-xl bg-cyan-50/60 px-3 py-2.5 text-sm text-cyan-900">
                Once it’s placed, its code shows on the next screen. They scan it with their phone’s camera and pay on their order page.
              </p>
            ) : (
              <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-700">{pays.find((c) => c.value === 'later')?.hint} Record the payment on the order when they pay.</p>
            )}
          </Section>

          <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
            {noteOpen || draft.note ? (
              <Field label="Office note · optional" htmlFor="counter-note" hint="Only staff see it.">
                <textarea
                  id="counter-note"
                  rows={2}
                  value={draft.note}
                  onChange={(e) => change({ ...draft, note: e.target.value })}
                  maxLength={OFFICE_NOTE_MAX}
                  disabled={placing}
                  autoFocus={noteOpen && !draft.note}
                  className={textareaClass}
                />
                <FieldError message={errorFor('note')} />
              </Field>
            ) : (
              <button type="button" onClick={() => setNoteOpen(true)} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-cyan-700 hover:text-cyan-800 sm:min-h-9">
                <PencilSquareIcon className="h-4 w-4" aria-hidden="true" />Add a note
              </button>
            )}
          </div>

          {/* The main action: in the card from lg up; in a bar at the bottom on a phone and tablet. */}
          <div className="sticky bottom-0 z-10 hidden space-y-2 rounded-b-2xl border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur lg:block">
            {refusal && <ErrorBanner message={refusal.message} />}
            {tried && Object.keys(problems).length > 0 && <p className="text-sm text-rose-600">Fill in what’s marked, then place the order.</p>}
            {why && <p className="text-sm text-amber-800">{why}</p>}
            {placeButton()}
          </div>
        </form>
      </div>

      <PhoneActionBar>
        {refusal && <ErrorBanner message={refusal.message} />}
        <div className={`flex items-center gap-3 ${refusal ? 'mt-2' : ''}`}>
          <div className="min-w-0 shrink-0">
            <p className="text-xs text-slate-500">{count === 0 ? 'Nothing yet' : count === 1 ? '1 item' : `${count} items`}</p>
            {pending ? (
              <Placeholder className="mt-1 h-6 w-20" />
            ) : (
              <p className={`text-lg font-bold tabular-nums text-slate-900 transition-opacity duration-150 ${confirmed || items.length === 0 ? '' : 'opacity-60'}`}>{formatCents(items.length ? total : 0)}</p>
            )}
          </div>
          {placeButton('flex-1 !px-3 !text-sm')}
        </div>
      </PhoneActionBar>

      <LeaveConfirmModal target={guard.target} onStay={guard.stay} onLeave={guard.leave} message="This order isn’t placed yet. If you leave now, it’s lost." />
    </ShopPage>
  )
}

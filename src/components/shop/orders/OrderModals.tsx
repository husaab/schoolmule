'use client'

// The order panel's three dialogs: Swap size (the product's other sizes, the
// ones it can't be marked and why; for a product with two or more options,
// a row of chips per option instead), Record a payment (cash, a cheque or other,
// up to what is still owed), and Cancel order (an optional note for the
// family, with "Put the items back in stock" and "Email the family" ticked).
// Swapping a bundle's item (slice 7) offers its product's other combinations
// in stock; price doesn't come into it.
// Each sends once, shows its button busy, keeps the dialog open on a refusal
// with the server's sentence, and hands the whole order back when it worked.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowsRightLeftIcon, BanknotesIcon, CheckIcon, XCircleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass, textareaClass } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { centsToInput, formatCents, parseDollars } from '@/lib/paymentField'
import {
  CANCEL_NOTE_MAX,
  PAID_REFUSAL,
  PAYMENT_KINDS,
  PAYMENT_NOTE_MAX,
  cancelBlock,
  handedOverTotals,
  orderEmail,
  paymentAmountProblem,
  isCombination,
  receiptLine,
  swapOptionState,
  swapRows,
  swapValues,
} from '@/lib/shopOrders'
import { choiceState, chosenVariant, pickChoice, type Choices } from '@/lib/shopOptions'
import { isPartLine } from '@/lib/shopBundles'
import { isApiError } from '@/services/apiClient'
import { cancelShopOrder, getShopOrderSwapOptions, recordShopOrderPayment, swapShopOrderLine } from '@/services/shopOrdersService'
import type { OfficePaymentKind, ShopOrderDetail, ShopOrderLine, SwapOption } from '@/services/types/shop'
import OptionChips from '../OptionChips'
import { ErrorBanner, FieldError, SmallSpinner, invalidClass } from '../shopUi'

const checkbox = 'mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500'

// ─── Swap size ──────────────────────────────────────────────────────

export function SwapSizeModal({ order, line, onClose, onSwapped }: { order: ShopOrderDetail; line: ShopOrderLine | null; onClose: () => void; onSwapped: (order: ShopOrderDetail, label: string) => void }) {
  return (
    <Modal isOpen={Boolean(line)} onClose={onClose} size="md" ariaLabel={line && isCombination(line.sizeLabel) ? 'Swap' : 'Swap size'}>
      {line && <SwapForm key={line.lineId} order={order} line={line} onClose={onClose} onSwapped={onSwapped} />}
    </Modal>
  )
}

function SwapForm({ order, line, onClose, onSwapped }: { order: ShopOrderDetail; line: ShopOrderLine; onClose: () => void; onSwapped: (order: ShopOrderDetail, label: string) => void }) {
  const [options, setOptions] = useState<SwapOption[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [choice, setChoice] = useState<string | null>(null)
  // Choosing by options: the line's own combination to start from.
  const [choices, setChoices] = useState<Choices | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    getShopOrderSwapOptions(order.orderId, line.lineId)
      .then((res) => { if (live) setOptions(res.data.options) })
      .catch((err) => { if (live) setLoadError(errorMessage(err, 'Could not load the sizes')) })
    return () => { live = false }
  }, [order.orderId, line.lineId])

  const byOptions = options ? swapRows(options, line.sizeLabel) : null
  const combos = (options ?? []).map((o) => ({ ...o, optionValues: swapValues(o) }))
  const canSwap = (o: SwapOption) => !swapOptionState(o, line.sizeLabel).disabled
  const chosen = byOptions ? choices ?? byOptions.current : null
  const combo = byOptions && chosen ? chosenVariant(combos, chosen) : null
  const comboState = combo ? swapOptionState(combo, line.sizeLabel) : null
  const picked = byOptions ? (combo && comboState && !comboState.disabled ? combo : null) : options?.find((o) => o.variantId === choice) ?? null

  const swap = async () => {
    if (!picked || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await swapShopOrderLine(order.orderId, line.lineId, picked.variantId)
      onSwapped(res.data, picked.label)
    } catch (err) {
      setError(errorMessage(err, 'Could not swap the size'))
      setBusy(false)
    }
  }

  const choosable = (options ?? []).filter((o) => !swapOptionState(o, line.sizeLabel).disabled)
  const combination = isCombination(line.sizeLabel) || Boolean(byOptions)
  // A bundle's item: its price is the bundle's, so only the stock moves.
  const part = isPartLine(line)
  const bundleName = part ? order.lines.find((l) => l.lineId === line.parentLineId)?.name ?? null : null
  const sameNote = part ? 'The stock of both is updated. The bundle’s price stays as it is.' : null

  return (
    <form onSubmit={(e) => { e.preventDefault(); void swap() }}>
      <ModalHeader title={combination ? 'Swap' : 'Swap size'} subtitle={`${line.name}${line.sizeLabel ? ` · ${line.sizeLabel} now` : ''}${line.quantity > 1 ? ` · ${line.quantity} of them` : ''}${bundleName ? ` · in ${bundleName}` : ''}`} icon={ArrowsRightLeftIcon} />
      <ModalBody>
        {loadError ? (
          <ErrorBanner message={loadError} />
        ) : !options ? (
          <SmallSpinner className="py-8" />
        ) : options.length === 0 ? (
          <p className="text-sm text-slate-600">{combination ? 'This product has nothing else to swap to.' : 'This product has no other sizes.'}</p>
        ) : byOptions && chosen ? (
          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm text-slate-600">{sameNote ?? 'Same price only. The stock of both is updated, and the payment’s line takes the new one.'}</legend>
            <OptionChips
              idPrefix={`swap-${line.lineId}`}
              options={byOptions.rows.map((values) => ({ name: '', values }))}
              choices={chosen}
              state={(i, value) => choiceState(combos, chosen, i, value, canSwap, (o) => o.stock === 'out')}
              onPick={(i, value) => setChoices(pickChoice(combos, chosen, i, value, canSwap))}
            />
            <p className={`rounded-xl px-3 py-2 text-sm ${picked ? 'bg-cyan-50 text-cyan-900' : 'bg-slate-50 text-slate-600'}`} aria-live="polite">
              {picked
                ? `${picked.label}${comboState?.note ? ` · ${comboState.note}` : part ? '' : ' · same price'}`
                : combo && comboState
                  ? `${combo.label} · ${comboState.note ?? 'Can’t be swapped to'}`
                  : chosen.some((c) => c === null)
                    ? 'Choose one of each.'
                    : chosen.join(' / ') === line.sizeLabel
                      ? 'That’s the one it is now. Choose another.'
                      : 'That one isn’t on sale.'}
            </p>
            {choosable.length === 0 && <p className="text-sm text-slate-600">Nothing else can be swapped to right now.</p>}
            {options.some((o) => !o.samePrice) && <p className="text-xs text-slate-500">One with a different price can’t be swapped to: refund this one and place a new order.</p>}
          </fieldset>
        ) : (
          <fieldset>
            <legend className="mb-2 text-sm text-slate-600">{sameNote ?? 'Same price only. The stock of both sizes is updated, and the payment’s line takes the new size.'}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {options.map((o) => {
                const state = swapOptionState(o, line.sizeLabel)
                const on = choice === o.variantId
                return (
                  <label
                    key={o.variantId}
                    className={`relative flex min-h-14 flex-col justify-center rounded-xl border px-3 py-2 text-sm transition-colors ${
                      state.disabled
                        ? 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50 text-slate-400'
                        : on
                          ? 'cursor-pointer border-cyan-400 bg-cyan-50 text-cyan-900 ring-1 ring-cyan-400'
                          : 'cursor-pointer border-slate-200 bg-white text-slate-800 hover:border-cyan-300'
                    }`}
                  >
                    <input type="radio" name="swap-size" className="sr-only" disabled={state.disabled} checked={on} onChange={() => setChoice(o.variantId)} />
                    <span className="font-medium">{o.label}</span>
                    {state.note && <span className={`text-xs ${state.disabled ? '' : 'text-amber-700'}`}>{state.note}</span>}
                    {on && <CheckIcon className="absolute right-2 top-2 h-4 w-4 text-cyan-600" aria-hidden="true" />}
                  </label>
                )
              })}
            </div>
            {choosable.length === 0 && <p className="mt-3 text-sm text-slate-600">No other size can be swapped to right now.</p>}
            {options.some((o) => !o.samePrice) && <p className="mt-3 text-xs text-slate-500">A size with a different price can’t be swapped to: refund this one and place a new order.</p>}
          </fieldset>
        )}
        <ErrorBanner message={error} />
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" loading={busy} disabled={!picked}>{picked ? `Swap to ${picked.label}` : 'Swap'}</Button>
      </ModalFooter>
    </form>
  )
}

// ─── Record a payment ───────────────────────────────────────────────

export function RecordPaymentModal({ order, open, onClose, onRecorded }: { order: ShopOrderDetail; open: boolean; onClose: () => void; onRecorded: (order: ShopOrderDetail, kind: OfficePaymentKind) => void }) {
  return (
    <Modal isOpen={open} onClose={onClose} size="md" ariaLabel="Record a payment">
      {open && <PaymentForm order={order} onClose={onClose} onRecorded={onRecorded} />}
    </Modal>
  )
}

function PaymentForm({ order, onClose, onRecorded }: { order: ShopOrderDetail; onClose: () => void; onRecorded: (order: ShopOrderDetail, kind: OfficePaymentKind) => void }) {
  const [kind, setKind] = useState<OfficePaymentKind>('cash')
  const [amountText, setAmountText] = useState(centsToInput(order.balanceCents))
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const problem = paymentAmountProblem(amountText, order.balanceCents)
  const cents = parseDollars(amountText)

  const record = async () => {
    setTried(true)
    if (problem || busy || cents === null) return
    setBusy(true)
    setError(null)
    try {
      const res = await recordShopOrderPayment(order.orderId, { kind, amountCents: cents, ...(note.trim() ? { note: note.trim() } : {}) })
      onRecorded(res.data, kind)
    } catch (err) {
      setError(errorMessage(err, 'Could not record the payment'))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void record() }}>
      <ModalHeader title="Record a payment" subtitle={`Order #${order.orderNumber} · ${formatCents(order.balanceCents)} still to pay`} icon={BanknotesIcon} />
      <ModalBody>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">Paid by</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {PAYMENT_KINDS.map((k) => (
              <label
                key={k.kind}
                className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border text-sm font-medium transition-colors ${kind === k.kind ? 'border-cyan-400 bg-cyan-50 text-cyan-900 ring-1 ring-cyan-400' : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-300'}`}
              >
                <input type="radio" name="pay-kind" className="sr-only" checked={kind === k.kind} onChange={() => setKind(k.kind)} />
                {k.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Amount received" htmlFor="pay-amount">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500">$</span>
            <input
              id="pay-amount"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              inputMode="decimal"
              autoFocus
              aria-invalid={tried && Boolean(problem)}
              className={`${inputClass} !w-40 pl-7 tabular-nums ${invalidClass(tried && Boolean(problem))}`}
            />
          </div>
          <FieldError message={tried ? problem : null} />
        </Field>
        <Field label="Note · optional" htmlFor="pay-note" hint="Only staff see it, with the payment.">
          <input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={PAYMENT_NOTE_MAX} placeholder={kind === 'cheque' ? 'e.g. Cheque 1043' : ''} className={inputClass} />
        </Field>
        <p className="text-xs text-slate-500">{receiptLine(order)}</p>
        <ErrorBanner message={error} />
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" loading={busy}>{cents && !problem ? `Record ${formatCents(cents)}` : 'Record payment'}</Button>
      </ModalFooter>
    </form>
  )
}

// ─── Cancel order ───────────────────────────────────────────────────

export function CancelOrderModal({
  order,
  open,
  canFinance,
  onClose,
  onCancelled,
  onOpenPayment,
}: {
  order: ShopOrderDetail
  open: boolean
  canFinance: boolean
  onClose: () => void
  onCancelled: (order: ShopOrderDetail) => void
  onOpenPayment: () => void
}) {
  return (
    <Modal isOpen={open} onClose={onClose} size="md" ariaLabel="Cancel order">
      {open && <CancelForm order={order} canFinance={canFinance} onClose={onClose} onCancelled={onCancelled} onOpenPayment={onOpenPayment} />}
    </Modal>
  )
}

function CancelForm({ order, canFinance, onClose, onCancelled, onOpenPayment }: { order: ShopOrderDetail; canFinance: boolean; onClose: () => void; onCancelled: (order: ShopOrderDetail) => void; onOpenPayment: () => void }) {
  const [note, setNote] = useState('')
  const [restock, setRestock] = useState(true)
  const email = orderEmail(order)
  // Without an email (a counter order made without one) there's nobody to email.
  const [notify, setNotify] = useState(Boolean(email))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The server said it was paid after all (someone paid while this was open).
  const [refusedPaid, setRefusedPaid] = useState(false)

  const blocked = refusedPaid ? PAID_REFUSAL : cancelBlock(order)
  const handed = handedOverTotals(order.lines).handed

  const cancel = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await cancelShopOrder(order.orderId, { ...(note.trim() ? { note: note.trim() } : {}), restock, notify })
      onCancelled(res.data)
    } catch (err) {
      if (isApiError(err) && err.code === 'PAID') setRefusedPaid(true)
      else setError(errorMessage(err, 'Could not cancel the order'))
      setBusy(false)
    }
  }

  if (blocked) {
    return (
      <>
        <ModalHeader title="This order can’t be cancelled" subtitle={`Order #${order.orderNumber}`} icon={XCircleIcon} tone="warning" />
        <ModalBody>
          <p className="text-sm leading-relaxed text-slate-700">{blocked}</p>
          {!canFinance && blocked === PAID_REFUSAL && <p className="text-sm text-slate-500">Someone with Finance can make the refund.</p>}
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {canFinance && order.chargeId && blocked === PAID_REFUSAL && <Button onClick={onOpenPayment}>Open payment</Button>}
          {canFinance && !order.chargeId && blocked === PAID_REFUSAL && (
            <Link href="/finance/payments" className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2 text-sm font-medium text-white">Finance → Payments</Link>
          )}
        </ModalFooter>
      </>
    )
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void cancel() }}>
      <ModalHeader title={`Cancel order #${order.orderNumber}?`} subtitle={`${order.buyerName} · ${formatCents(order.totalCents)}, nothing paid`} icon={XCircleIcon} tone="danger" />
      <ModalBody>
        <Field label="A note for the family · optional" htmlFor="cancel-note" hint="It goes in the email and on their order page.">
          <textarea id="cancel-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={CANCEL_NOTE_MAX} placeholder="e.g. We’re out of this size until January. Please order again then." className={textareaClass} />
        </Field>
        <div className="space-y-2.5">
          <label className="flex items-start gap-2.5 text-sm text-slate-700">
            <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className={checkbox} />
            <span>
              Put the items back in stock
              {handed > 0 && <span className="block text-xs text-slate-500">Items already handed over stay with the family and aren’t put back.</span>}
            </span>
          </label>
          {email && (
            <label className="flex items-start gap-2.5 text-sm text-slate-700">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className={checkbox} />
              <span>Email the family <span className="text-slate-500">({email})</span></span>
            </label>
          )}
        </div>
        <ErrorBanner message={error} />
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Keep the order</Button>
        <Button type="submit" variant="danger" loading={busy}>Cancel order</Button>
      </ModalFooter>
    </form>
  )
}

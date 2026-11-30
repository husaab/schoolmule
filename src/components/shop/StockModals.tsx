'use client'

// Shop → Stock's two modals: Adjust one size (add a delivery or take some
// away, set the number after a count, or stop counting, with a reason and an
// optional note), and that size's history, newest first.

import React, { useEffect, useState } from 'react'
import { AdjustmentsHorizontalIcon, ClockIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import {
  ADJUST_MODES,
  ADJUST_REASONS,
  STOCK_NOTE_MAX,
  adjustInput,
  adjustProblem,
  adjustResult,
  defaultAdjustReason,
  movementChange,
  movementReasonLabel,
  newAdjustDraft,
  stockLabel,
  stockRowName,
  type AdjustDraft,
} from '@/lib/shop'
import { adjustShopStock, getShopStockHistory } from '@/services/shopService'
import type { StockAdjustReason, StockMovement, StockRow } from '@/services/types/shop'
import { ErrorBanner, SmallSpinner, invalidClass } from './shopUi'

// ─── Adjust ─────────────────────────────────────────────────────────

export function StockAdjustModal({ row, onClose, onAdjusted }: { row: StockRow | null; onClose: () => void; onAdjusted: (row: StockRow) => void }) {
  return (
    <Modal isOpen={Boolean(row)} onClose={onClose} size="lg" ariaLabel="Adjust stock">
      {row && <AdjustForm key={row.variantId} row={row} onClose={onClose} onAdjusted={onAdjusted} />}
    </Modal>
  )
}

function AdjustForm({ row, onClose, onAdjusted }: { row: StockRow; onClose: () => void; onAdjusted: (row: StockRow) => void }) {
  const [draft, setDraft] = useState<AdjustDraft>(newAdjustDraft(row.stockQty === null ? 'set' : 'add'))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const problem = adjustProblem(draft, row.stockQty)
  const after = adjustResult(draft, row.stockQty)
  const modes = ADJUST_MODES.filter((m) => m.mode !== 'untrack' || row.stockQty !== null)

  const save = async () => {
    setTried(true)
    if (problem) return
    setBusy(true)
    setError(null)
    try {
      const res = await adjustShopStock(adjustInput(row.variantId, draft))
      onAdjusted(res.data.row)
    } catch (err) {
      setError(errorMessage(err, 'Could not change the stock'))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
      <ModalHeader title="Adjust stock" subtitle={`${stockRowName(row)} · ${row.stockQty === null ? 'not counted now' : `${row.stockQty} in stock now`}`} icon={AdjustmentsHorizontalIcon} />
      <ModalBody>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium text-slate-700">What happened</legend>
          {modes.map((m) => (
            <label key={m.mode} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${draft.mode === m.mode ? 'border-cyan-300 bg-cyan-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
              <input
                type="radio"
                name="adjust-mode"
                checked={draft.mode === m.mode}
                onChange={() => setDraft({ ...draft, mode: m.mode, reason: defaultAdjustReason(m.mode) })}
                className="mt-0.5 h-4 w-4 border-slate-300 text-cyan-600 focus:ring-cyan-500"
              />
              <span>
                <span className="block text-sm font-medium text-slate-900">{m.mode === 'set' && row.stockQty === null ? 'Start counting' : m.label}</span>
                <span className="block text-xs text-slate-500">{m.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <FieldRow>
          {draft.mode !== 'untrack' ? (
            <Field label={draft.mode === 'add' ? 'How many' : 'How many you counted'} htmlFor="adjust-qty" hint={draft.mode === 'add' ? 'For example 20, or −2 to take two away.' : undefined}>
              <input
                id="adjust-qty"
                value={draft.quantityText}
                onChange={(e) => setDraft({ ...draft, quantityText: e.target.value })}
                inputMode={draft.mode === 'add' ? 'text' : 'numeric'}
                autoFocus
                aria-invalid={tried && Boolean(problem)}
                className={`${inputClass} !w-36 tabular-nums ${invalidClass(tried && Boolean(problem))}`}
              />
            </Field>
          ) : (
            <div />
          )}
          <Field label="Reason" htmlFor="adjust-reason">
            <select id="adjust-reason" value={draft.reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value as StockAdjustReason })} className={selectClass}>
              {ADJUST_REASONS.map((r) => <option key={r.reason} value={r.reason}>{r.label}</option>)}
            </select>
          </Field>
        </FieldRow>
        <Field label="Note · optional" htmlFor="adjust-note" hint="Only staff see it, in this size’s history.">
          <input
            id="adjust-note"
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
            maxLength={STOCK_NOTE_MAX}
            placeholder="e.g. Box from the supplier, invoice 2231"
            className={inputClass}
          />
        </Field>

        {after !== undefined && !problem && (
          <p className="rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-700">
            {after === null ? 'It will show as always available.' : <>It will have <span className="font-semibold text-slate-900">{after}</span>{after === 0 ? ', and show as sold out.' : '.'}</>}
          </p>
        )}
        {tried && problem && <ErrorBanner message={problem} />}
        <ErrorBanner message={error} />
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" loading={busy}>{draft.mode === 'untrack' ? 'Stop counting' : 'Save'}</Button>
      </ModalFooter>
    </form>
  )
}

// ─── History ────────────────────────────────────────────────────────

const WHEN = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

export function StockHistoryModal({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  return (
    <Modal isOpen={Boolean(row)} onClose={onClose} size="lg" ariaLabel="Stock history">
      {row && <HistoryList key={row.variantId} row={row} onClose={onClose} />}
    </Modal>
  )
}

function HistoryList({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const [list, setList] = useState<StockMovement[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    getShopStockHistory(row.variantId)
      .then((res) => { if (live) setList(res.data) })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the history')) })
    return () => { live = false }
  }, [row.variantId])

  return (
    <>
      <ModalHeader title="Stock history" subtitle={`${stockRowName(row)} · ${stockLabel(row.stockQty)} now`} icon={ClockIcon} />
      <ModalBody>
        {error ? (
          <ErrorBanner message={error} />
        ) : !list ? (
          <SmallSpinner />
        ) : list.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Nothing has changed its stock yet.</p>
        ) : (
          <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {list.map((m) => (
              <li key={m.movementId} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
                <span className="w-44 shrink-0 text-xs text-slate-500">{WHEN.format(new Date(m.createdAt))}</span>
                <span className="min-w-0 flex-1 text-sm text-slate-800">
                  <span className={`font-semibold tabular-nums ${m.delta < 0 ? 'text-rose-700' : m.delta > 0 ? 'text-emerald-700' : 'text-slate-700'}`}>{movementChange(m)}</span>
                  <span className="text-slate-600"> · {movementReasonLabel(m.reason)}</span>
                  {m.userName && <span className="text-slate-500"> ({m.userName})</span>}
                  {m.note && <span className="mt-0.5 block break-words text-xs text-slate-500">{m.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {list && list.length >= 50 && <p className="text-xs text-slate-500">The 50 most recent changes.</p>}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </ModalFooter>
    </>
  )
}

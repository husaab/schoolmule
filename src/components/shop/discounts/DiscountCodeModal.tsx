'use client'

// New code and Edit code (Shop → Discount codes, slice 8), one short dialog:
// the code (typed in any case, kept in capitals), percent or amount off, on
// everything or on chosen products (found by a search), and the optional
// limits, each behind a small "Add a limit" so the dialog stays short until
// one is wanted: dates, the smallest order, how many uses, once per family,
// and a note for the office. The summary families' code reads as is shown
// as it is typed. A refused save keeps everything and shows the server's
// sentence beside what it is about.

import React, { useMemo, useState } from 'react'
import { CheckIcon, MagnifyingGlassIcon, PlusIcon, TagIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass, textareaClass } from '@/components/shared/modalKit'
import {
  CODE_MAX,
  CODE_NOTE_MAX,
  LIMIT_CHOICES,
  closeLimit,
  codeDraftFrom,
  codeErrorPlace,
  codeInput,
  codePatch,
  codeProblems,
  draftSummary,
  newCodeDraft,
  normalizeCode,
  openLimit,
  toggleCodeProduct,
  type CodeDraft,
  type CodeField,
  type CodeLimit,
} from '@/lib/shopDiscounts'
import { productMatches } from '@/lib/shop'
import { isApiError } from '@/services/apiClient'
import { createDiscountCode, updateDiscountCode } from '@/services/shopService'
import type { DiscountCode, ShopProduct } from '@/services/types/shop'
import { ErrorBanner, FieldError, ProductThumb, invalidClass } from '../shopUi'

const segment = (on: boolean) =>
  `flex min-h-10 flex-1 cursor-pointer items-center justify-center px-3 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none sm:flex-none ${
    on ? 'bg-cyan-50 text-cyan-800 shadow-[inset_0_0_0_1px_#06b6d4]' : 'text-slate-600 hover:bg-slate-50'
  }`

const addChip =
  'inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed border-cyan-300 bg-white px-3 text-xs font-medium text-cyan-800 transition-colors duration-150 hover:bg-cyan-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none'

/** One limit that has been added: its control, and × to take it away. */
function LimitBox({ title, onRemove, children }: { title: string; onRemove: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 transition duration-150 starting:opacity-0 motion-reduce:transition-none">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
        <button type="button" onClick={onRemove} aria-label={`Take away ${title.toLowerCase()}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-600">
          <XMarkIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {children}
    </div>
  )
}

export default function DiscountCodeModal({ open, code, codes, products, onClose, onSaved }: {
  open: boolean
  /** The code being edited, or null for a new one. */
  code: DiscountCode | null
  /** The school's codes, so a name already taken says so at once. */
  codes: readonly DiscountCode[]
  /** The school's products to choose from (null while they load). */
  products: ShopProduct[] | null
  onClose: () => void
  onSaved: (saved: DiscountCode, created: boolean) => void
}) {
  return (
    <Modal isOpen={open} onClose={onClose} size="lg" ariaLabel={code ? `Edit ${code.code}` : 'New code'} fullScreenOnMobile>
      {/* A fresh form each time it opens, for this code. */}
      {open && <CodeForm key={code?.codeId ?? 'new'} code={code} codes={codes} products={products} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  )
}

function CodeForm({ code, codes, products, onClose, onSaved }: {
  code: DiscountCode | null
  codes: readonly DiscountCode[]
  products: ShopProduct[] | null
  onClose: () => void
  onSaved: (saved: DiscountCode, created: boolean) => void
}) {
  const [draft, setDraft] = useState<CodeDraft>(() => (code ? codeDraftFrom(code) : newCodeDraft()))
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<Partial<Record<CodeField, string>>>({})
  const [general, setGeneral] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')

  const problems = tried ? codeProblems(draft, codes, code?.codeId ?? null) : {}
  const errorFor = (f: CodeField) => problems[f] ?? serverErrors[f] ?? null
  const set = (next: CodeDraft, field?: CodeField) => {
    setDraft(next)
    if (field && serverErrors[field]) setServerErrors((e) => ({ ...e, [field]: undefined }))
  }

  // Products that can be chosen: not archived (the code's own chosen ones stay, whatever they are now).
  const choosable = useMemo(
    () => (products ?? []).filter((p) => p.status !== 'archived' || draft.productIds.includes(p.productId)),
    [products, draft.productIds],
  )
  const nameOf = (id: string) => (products ?? []).find((p) => p.productId === id)?.name ?? code?.products.find((p) => p.productId === id)?.name ?? null
  const shown = query.trim() ? choosable.filter((p) => productMatches(p, query)) : choosable
  const summary = draftSummary(draft, nameOf)
  const limitsOpen = LIMIT_CHOICES.filter((c) => !draft.limits.includes(c.limit))

  const save = async () => {
    setTried(true)
    setGeneral(null)
    setServerErrors({})
    if (Object.keys(codeProblems(draft, codes, code?.codeId ?? null)).length > 0) return
    setSaving(true)
    try {
      if (code) {
        const patch = codePatch(draft, code)
        if (Object.keys(patch).length === 0) {
          onClose()
          return
        }
        const res = await updateDiscountCode(code.codeId, patch)
        onSaved(res.data, false)
      } else {
        const res = await createDiscountCode(codeInput(draft))
        onSaved(res.data, true)
      }
    } catch (err) {
      if (!isApiError(err)) setGeneral('Couldn’t reach SchoolMule, so nothing was saved. Your code is still here; try again.')
      else if (err.status === 404) setGeneral(err.message)
      else {
        const place = codeErrorPlace(err.message, err.code)
        if (place) setServerErrors({ [place]: err.message })
        else setGeneral(err.message)
      }
    } finally {
      setSaving(false)
    }
  }

  const add = (limit: CodeLimit) => set(openLimit(draft, limit))
  const remove = (limit: CodeLimit, field?: CodeField) => set(closeLimit(draft, limit), field)

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }} noValidate className="flex min-h-full flex-col">
      <ModalHeader title={code ? `Edit ${code.code}` : 'New code'} subtitle="Families type it at checkout." icon={TagIcon} />
      <ModalBody className="flex-1">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Field label="Code" htmlFor="code-name" hint="Letters, numbers and hyphens.">
            <input
              id="code-name"
              value={draft.code}
              onChange={(e) => set({ ...draft, code: e.target.value.toUpperCase().replace(/\s+/g, '') }, 'code')}
              maxLength={CODE_MAX}
              autoFocus={!code}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="WELCOME10"
              aria-invalid={Boolean(errorFor('code'))}
              className={`${inputClass} font-mono font-semibold uppercase tracking-wider placeholder:font-normal placeholder:normal-case ${invalidClass(Boolean(errorFor('code')))}`}
            />
            <FieldError message={errorFor('code')} />
          </Field>

          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700" id="code-off">What comes off</p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex overflow-hidden rounded-xl border border-slate-200 bg-white" role="radiogroup" aria-labelledby="code-off">
                {(['percent', 'amount'] as const).map((k) => (
                  <label key={k} className={segment(draft.kind === k)}>
                    <input type="radio" name="code-kind" className="sr-only" checked={draft.kind === k} onChange={() => set({ ...draft, kind: k }, 'amount')} />
                    {k === 'percent' ? 'Percent' : 'Amount'}
                  </label>
                ))}
              </div>
              <div className="relative">
                {draft.kind === 'amount' && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>}
                <label htmlFor="code-amount" className="sr-only">{draft.kind === 'percent' ? 'Percent off' : 'Amount off'}</label>
                <input
                  id="code-amount"
                  value={draft.kind === 'percent' ? draft.percentText : draft.amountText}
                  onChange={(e) => set(draft.kind === 'percent' ? { ...draft, percentText: e.target.value } : { ...draft, amountText: e.target.value }, 'amount')}
                  inputMode={draft.kind === 'percent' ? 'numeric' : 'decimal'}
                  placeholder={draft.kind === 'percent' ? '10' : '5.00'}
                  aria-invalid={Boolean(errorFor('amount'))}
                  className={`${inputClass} !w-28 tabular-nums ${draft.kind === 'amount' ? 'pl-6' : 'pr-8'} ${invalidClass(Boolean(errorFor('amount')))}`}
                />
                {draft.kind === 'percent' && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">%</span>}
              </div>
              <span className="text-sm text-slate-500">off</span>
            </div>
            <FieldError message={errorFor('amount')} />
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700" id="code-scope">On</p>
          <div className="inline-flex w-full overflow-hidden rounded-xl border border-slate-200 bg-white sm:w-auto" role="radiogroup" aria-labelledby="code-scope">
            {(['all', 'some'] as const).map((k) => (
              <label key={k} className={segment(draft.scope === k)}>
                <input type="radio" name="code-scope" className="sr-only" checked={draft.scope === k} onChange={() => set({ ...draft, scope: k }, 'products')} />
                {k === 'all' ? 'Everything' : 'Chosen products'}
              </label>
            ))}
          </div>
          {draft.scope === 'all' && <p className="mt-1.5 text-xs text-slate-500">Everything that can be discounted. Products marked “No discounts on this” are left out.</p>}
          {draft.scope === 'some' && (
            <div className="mt-2 space-y-2">
              <div className="relative">
                <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a product"
                  aria-label="Find a product"
                  className={`${inputClass} pl-9`}
                />
              </div>
              <ul className={`max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border ${errorFor('products') ? 'border-rose-300' : 'border-slate-200'}`} aria-label="Products">
                {products === null ? (
                  <li className="px-3 py-3 text-sm text-slate-500">Loading your products…</li>
                ) : shown.length === 0 ? (
                  <li className="px-3 py-3 text-sm text-slate-500">{choosable.length === 0 ? 'Your shop has no products yet.' : 'Nothing matches.'}</li>
                ) : (
                  shown.map((p) => {
                    const on = draft.productIds.includes(p.productId)
                    const skipped = p.discountable === false
                    return (
                      <li key={p.productId}>
                        <label className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 transition-colors duration-150 motion-reduce:transition-none ${on ? 'bg-cyan-50/60' : 'hover:bg-slate-50'}`}>
                          <input type="checkbox" checked={on} onChange={() => set(toggleCodeProduct(draft, p.productId), 'products')} className="h-4 w-4 shrink-0 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500" />
                          <ProductThumb url={p.images[0]?.thumbUrl} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-900">{p.name}</span>
                            {(skipped || p.status !== 'active') && (
                              <span className="block text-xs text-slate-500">{[p.status === 'draft' ? 'Draft' : p.status === 'archived' ? 'Archived' : null, skipped ? 'No discounts on this' : null].filter(Boolean).join(' · ')}</span>
                            )}
                          </span>
                        </label>
                      </li>
                    )
                  })
                )}
              </ul>
              <p className="text-xs text-slate-500">{draft.productIds.length === 0 ? 'Tick what it takes money off.' : `${draft.productIds.length} chosen.`}</p>
            </div>
          )}
          <FieldError message={errorFor('products')} />
        </div>

        {/* The limits: each one only once it is added. */}
        {draft.limits.includes('dates') && (
          <LimitBox title="Dates" onRemove={() => remove('dates', 'dates')}>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <label htmlFor="code-starts" className="sr-only">First day</label>
              <span>From</span>
              <input id="code-starts" type="date" value={draft.startsOn} onChange={(e) => set({ ...draft, startsOn: e.target.value }, 'dates')} className={`${inputClass} !w-auto bg-white`} aria-invalid={Boolean(errorFor('dates'))} />
              <label htmlFor="code-ends" className="sr-only">Last day</label>
              <span>to</span>
              <input id="code-ends" type="date" value={draft.endsOn} onChange={(e) => set({ ...draft, endsOn: e.target.value }, 'dates')} className={`${inputClass} !w-auto bg-white`} aria-invalid={Boolean(errorFor('dates'))} />
            </div>
            <p className="mt-1 text-xs text-slate-500">Either can be left empty. Days are school time.</p>
            <FieldError message={errorFor('dates')} />
          </LimitBox>
        )}
        {draft.limits.includes('min') && (
          <LimitBox title="Smallest order" onRemove={() => remove('min', 'min')}>
            <label htmlFor="code-min" className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              On orders of
              <span className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">$</span>
                <input id="code-min" value={draft.minText} onChange={(e) => set({ ...draft, minText: e.target.value }, 'min')} inputMode="decimal" placeholder="50.00" aria-invalid={Boolean(errorFor('min'))} className={`${inputClass} !w-28 bg-white pl-6 tabular-nums ${invalidClass(Boolean(errorFor('min')))}`} />
              </span>
              or more
            </label>
            <p className="mt-1 text-xs text-slate-500">Counted on what it can take money off, after staff and sibling prices.</p>
            <FieldError message={errorFor('min')} />
          </LimitBox>
        )}
        {draft.limits.includes('uses') && (
          <LimitBox title="Number of uses" onRemove={() => remove('uses', 'uses')}>
            <label htmlFor="code-uses" className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              Up to
              <input id="code-uses" value={draft.maxUsesText} onChange={(e) => set({ ...draft, maxUsesText: e.target.value }, 'uses')} inputMode="numeric" placeholder="100" aria-invalid={Boolean(errorFor('uses'))} className={`${inputClass} !w-24 bg-white tabular-nums ${invalidClass(Boolean(errorFor('uses')))}`} />
              orders
            </label>
            <p className="mt-1 text-xs text-slate-500">A cancelled order gives its use back.</p>
            <FieldError message={errorFor('uses')} />
          </LimitBox>
        )}
        {draft.limits.includes('family') && (
          <LimitBox title="Once per family" onRemove={() => remove('family')}>
            <p className="flex items-start gap-2 text-sm text-slate-700">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
              Each family can use it once. They need to be signed in to use it.
            </p>
          </LimitBox>
        )}
        {draft.limits.includes('note') && (
          <LimitBox title="Note" onRemove={() => remove('note', 'note')}>
            <label htmlFor="code-note" className="sr-only">A note for the office</label>
            <textarea id="code-note" rows={2} value={draft.note} onChange={(e) => set({ ...draft, note: e.target.value }, 'note')} maxLength={CODE_NOTE_MAX} placeholder="Only staff see it. For example: for the fall fair flyer." className={`${textareaClass} bg-white`} />
            <FieldError message={errorFor('note')} />
          </LimitBox>
        )}

        {(limitsOpen.length > 0 || !draft.limits.includes('note')) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {limitsOpen.length > 0 && <span className="mr-1 text-xs text-slate-500">Add a limit</span>}
            {limitsOpen.map((c) => (
              <button key={c.limit} type="button" onClick={() => add(c.limit)} className={addChip}>
                <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />{c.label}
              </button>
            ))}
            {!draft.limits.includes('note') && (
              <button type="button" onClick={() => add('note')} className={`${addChip} border-slate-300 text-slate-600 hover:bg-slate-50`}>
                <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />Note
              </button>
            )}
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-xl border border-teal-100 bg-teal-50/70 px-3.5 py-2.5 text-sm text-teal-900" aria-live="polite">
          <TagIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          {summary ? (
            <span><span className="font-mono font-semibold">{normalizeCode(draft.code) || 'Your code'}</span> · {summary}</span>
          ) : (
            <span className="text-teal-800/80">Say what comes off, and it reads here as families’ codes do.</span>
          )}
        </div>
        <ErrorBanner message={general} />
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button type="submit" loading={saving}>{code ? 'Save code' : 'Make the code'}</Button>
      </ModalFooter>
    </form>
  )
}

'use client'

// "New product": a product or a bundle (slice 7: two big choices, a line
// each), then only a name. It is made as a draft (a product with one size, a
// bundle with no items yet), and its editor opens for the rest.

import React, { useState } from 'react'
import { CheckIcon, GiftIcon, TagIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { PRODUCT_NAME_MAX, productNameProblem } from '@/lib/shop'
import { createShopProduct } from '@/services/shopService'
import type { ShopProduct, ShopProductKind } from '@/services/types/shop'
import { errorMessage } from '@/components/finance/format'
import { FieldError, invalidClass } from './shopUi'

interface Props {
  isOpen: boolean
  onClose: () => void
  onCreated: (product: ShopProduct) => void
  /** Which choice starts picked (the Bundles filter opens on a bundle). */
  startKind?: ShopProductKind
}

const KINDS: { kind: ShopProductKind; title: string; line: string; icon: typeof TagIcon; placeholder: string }[] = [
  { kind: 'product', title: 'A product', line: 'One thing, in its sizes or colours: a polo, a hoodie, an agenda.', icon: TagIcon, placeholder: 'Polo shirt, navy' },
  { kind: 'bundle', title: 'A bundle', line: 'Several of your products at one price, each with its own size: a starter kit.', icon: GiftIcon, placeholder: 'Grade 1 starter kit' },
]

export default function NewProductModal({ isOpen, onClose, onCreated, startKind = 'product' }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" ariaLabel="New product">
      {/* Mounted only while open, so it starts empty each time. */}
      {isOpen && <NewProductForm onClose={onClose} onCreated={onCreated} startKind={startKind} />}
    </Modal>
  )
}

function NewProductForm({ onClose, onCreated, startKind }: Omit<Props, 'isOpen'> & { startKind: ShopProductKind }) {
  const [kind, setKind] = useState<ShopProductKind>(startKind)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const chosen = KINDS.find((k) => k.kind === kind) ?? KINDS[0]

  const create = async () => {
    const p = productNameProblem(name)
    if (p) return setProblem(p)
    setBusy(true)
    setProblem(null)
    try {
      const res = await createShopProduct(name.trim(), kind)
      onCreated(res.data)
    } catch (err) {
      setProblem(errorMessage(err, kind === 'bundle' ? 'Could not make the bundle' : 'Could not make the product'))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void create() }}>
      <ModalHeader title="New product" subtitle="It stays a draft, seen only by staff, until you put it on sale." icon={chosen.icon} />
      <ModalBody>
        <div role="radiogroup" aria-label="What are you making?" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {KINDS.map((k) => {
            const on = kind === k.kind
            const Icon = k.icon
            return (
              <button
                key={k.kind}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(k.kind)}
                className={`relative flex min-h-[6.5rem] cursor-pointer flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 active:scale-[0.99] motion-reduce:transition-none motion-reduce:active:scale-100 ${
                  on ? 'border-cyan-500 bg-cyan-50/70 shadow-[inset_0_0_0_1px_#06b6d4]' : 'border-slate-200 bg-white hover:border-cyan-300 hover:bg-cyan-50/30'
                }`}
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${on ? 'bg-gradient-to-br from-cyan-500 to-teal-500 text-white' : k.kind === 'bundle' ? 'bg-amber-50 text-amber-600' : 'bg-cyan-50 text-cyan-600'}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-slate-900">{k.title}</span>
                <span className="text-xs leading-snug text-slate-600">{k.line}</span>
                {on && (
                  <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-600 text-white" aria-hidden="true">
                    <CheckIcon className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <Field
          label="Name"
          htmlFor="new-product-name"
          required
          hint={kind === 'bundle' ? 'Shown on the shop and the receipt. You add what’s in it next.' : 'Shown on the shop, the receipt and the card payment form.'}
        >
          <input
            id="new-product-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={PRODUCT_NAME_MAX}
            autoFocus
            placeholder={chosen.placeholder}
            aria-invalid={Boolean(problem)}
            aria-describedby={problem ? 'new-product-problem' : undefined}
            className={`${inputClass} ${invalidClass(Boolean(problem))}`}
          />
          <FieldError id="new-product-problem" message={problem} />
        </Field>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" loading={busy}>{kind === 'bundle' ? 'Make the bundle' : 'Make the product'}</Button>
      </ModalFooter>
    </form>
  )
}

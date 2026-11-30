'use client'

// "New product": only a name is needed. It is made as a draft with one size,
// and its editor opens for the rest.

import React, { useState } from 'react'
import { TagIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { PRODUCT_NAME_MAX, productNameProblem } from '@/lib/shop'
import { createShopProduct } from '@/services/shopService'
import type { ShopProduct } from '@/services/types/shop'
import { errorMessage } from '@/components/finance/format'
import { FieldError, invalidClass } from './shopUi'

interface Props {
  isOpen: boolean
  onClose: () => void
  onCreated: (product: ShopProduct) => void
}

export default function NewProductModal({ isOpen, onClose, onCreated }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" ariaLabel="New product">
      {/* Mounted only while open, so it starts empty each time. */}
      {isOpen && <NewProductForm onClose={onClose} onCreated={onCreated} />}
    </Modal>
  )
}

function NewProductForm({ onClose, onCreated }: Omit<Props, 'isOpen'>) {
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const create = async () => {
    const p = productNameProblem(name)
    if (p) return setProblem(p)
    setBusy(true)
    setProblem(null)
    try {
      const res = await createShopProduct(name.trim())
      onCreated(res.data)
    } catch (err) {
      setProblem(errorMessage(err, 'Could not make the product'))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void create() }}>
      <ModalHeader title="New product" subtitle="Start with its name. It stays a draft, seen only by staff, until you put it on sale." icon={TagIcon} />
      <ModalBody>
        <Field label="Name" htmlFor="new-product-name" required hint="Shown on the shop, the receipt and the card payment form.">
          <input
            id="new-product-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={PRODUCT_NAME_MAX}
            autoFocus
            placeholder="Polo shirt, navy"
            aria-invalid={Boolean(problem)}
            aria-describedby={problem ? 'new-product-problem' : undefined}
            className={`${inputClass} ${invalidClass(Boolean(problem))}`}
          />
          <FieldError id="new-product-problem" message={problem} />
        </Field>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" loading={busy}>Make the product</Button>
      </ModalFooter>
    </form>
  )
}

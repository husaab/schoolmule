'use client'

// Shop settings → Categories: add, rename in place, move up or down, and
// remove after asking. Each change saves straight away and answers with the
// whole list. A removed category's products carry on without one.

import React, { useEffect, useState } from 'react'
import { PlusIcon } from '@heroicons/react/24/outline'
import { Button, inputClass } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { CATEGORY_NAME_MAX, categoryNameProblem, moveItem, productCountLabel } from '@/lib/shop'
import { createShopCategory, deleteShopCategory, listShopCategories, renameShopCategory, reorderShopCategories } from '@/services/shopService'
import type { ShopCategory } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { ErrorBanner, FieldError, MoveButtons, SmallSpinner, invalidClass, shopCard } from './shopUi'

export default function ShopCategories({ ready }: { ready: boolean }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [list, setList] = useState<ShopCategory[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [rowBusy, setRowBusy] = useState(false)
  const [rowError, setRowError] = useState<string | null>(null)
  const [moveError, setMoveError] = useState<string | null>(null)

  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  useEffect(() => {
    if (!ready) return
    let live = true
    listShopCategories()
      .then((res) => { if (live) { setList(res.data); setLoadError(null) } })
      .catch((err) => { if (live) setLoadError(errorMessage(err, 'Could not load your categories')) })
    return () => { live = false }
  }, [ready, tick])

  const closeRow = () => {
    setEditing(null)
    setRemoving(null)
    setRowError(null)
  }

  const add = async () => {
    const problem = categoryNameProblem(newName, list ?? [])
    if (problem) return setAddError(problem)
    setAdding(true)
    setAddError(null)
    try {
      const res = await createShopCategory(newName.trim())
      setList(res.data)
      setNewName('')
      notify('Category added', 'success')
    } catch (err) {
      setAddError(errorMessage(err, 'Could not add the category'))
    } finally {
      setAdding(false)
    }
  }

  const rename = async (c: ShopCategory) => {
    if (!editing) return
    if (editing.name.trim() === c.name) return closeRow()
    const problem = categoryNameProblem(editing.name, list ?? [], c.categoryId)
    if (problem) return setRowError(problem)
    setRowBusy(true)
    setRowError(null)
    try {
      const res = await renameShopCategory(c.categoryId, editing.name.trim())
      setList(res.data)
      closeRow()
      notify('Category renamed', 'success')
    } catch (err) {
      setRowError(errorMessage(err, 'Could not rename it'))
    } finally {
      setRowBusy(false)
    }
  }

  const remove = async (c: ShopCategory) => {
    setRowBusy(true)
    setRowError(null)
    try {
      const res = await deleteShopCategory(c.categoryId)
      setList(res.data)
      closeRow()
      notify(`${c.name} removed`, 'success')
    } catch (err) {
      setRowError(errorMessage(err, 'Could not remove it'))
    } finally {
      setRowBusy(false)
    }
  }

  const move = (index: number, delta: -1 | 1) => {
    if (!list) return
    const before = list
    const next = moveItem(list, index, delta)
    setList(next)
    setMoveError(null)
    reorderShopCategories(next.map((c) => c.categoryId))
      .then((res) => setList(res.data))
      .catch((err) => {
        setList(before)
        setMoveError(errorMessage(err, 'Could not change the order'))
      })
  }

  return (
    <section className={shopCard} aria-labelledby="shop-categories">
      <div className="border-b border-slate-100 p-4">
        <h2 id="shop-categories" className="text-sm font-semibold text-slate-900">Categories</h2>
        <p className="text-xs text-slate-500">Group your products, like Uniforms or Spirit wear. Families will see them in this order.</p>
      </div>
      <div className="space-y-3 p-4">
        {loadError && !list ? (
          <div>
            <ErrorBanner message={loadError} />
            <Button variant="secondary" className="mt-3" onClick={() => setTick((t) => t + 1)}>Try again</Button>
          </div>
        ) : !list ? (
          <SmallSpinner className="py-6" />
        ) : list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500">
            No categories yet. Products don’t need one, but they help families find things.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {list.map((c, i) => {
              const isEditing = editing?.id === c.categoryId
              const isRemoving = removing === c.categoryId
              return (
                <li key={c.categoryId} className={`px-3 py-2.5 ${isEditing || isRemoving ? 'bg-cyan-50/40' : ''}`}>
                  {isEditing && editing ? (
                    <form onSubmit={(e) => { e.preventDefault(); void rename(c) }} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={editing.name}
                        onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                        maxLength={CATEGORY_NAME_MAX}
                        aria-label="Category name"
                        autoFocus
                        aria-invalid={Boolean(rowError)}
                        className={`${inputClass} sm:flex-1 ${invalidClass(Boolean(rowError))}`}
                      />
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={closeRow} disabled={rowBusy}>Cancel</Button>
                        <Button type="submit" loading={rowBusy}>Save</Button>
                      </div>
                    </form>
                  ) : isRemoving ? (
                    <div className="space-y-2">
                      <p className="text-sm text-slate-700">
                        Remove <span className="font-medium text-slate-900">{c.name}</span>?{' '}
                        {c.productCount > 0 ? `Its ${productCountLabel(c.productCount).toLowerCase()} stay, without a category.` : 'No product uses it.'}
                      </p>
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={closeRow} disabled={rowBusy}>Cancel</Button>
                        <Button variant="danger" onClick={() => void remove(c)} loading={rowBusy}>Remove category</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <div className="min-w-[10rem] flex-1">
                        <p className="break-words text-sm font-medium text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">{productCountLabel(c.productCount)}</p>
                      </div>
                      <div className="ml-auto flex items-center gap-1">
                        <MoveButtons name={c.name} onMove={(d) => move(i, d)} canUp={i > 0} canDown={i < list.length - 1} />
                        <button type="button" onClick={() => { closeRow(); setEditing({ id: c.categoryId, name: c.name }) }} className="rounded-lg px-2 py-1.5 text-xs font-medium text-cyan-700 hover:bg-cyan-50" aria-label={`Rename ${c.name}`}>
                          Rename
                        </button>
                        <button type="button" onClick={() => { closeRow(); setRemoving(c.categoryId) }} className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={`Remove ${c.name}`}>
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                  {(isEditing || isRemoving) && <FieldError message={rowError} />}
                </li>
              )
            })}
          </ul>
        )}
        <ErrorBanner message={moveError} />

        {list && (
          <form onSubmit={(e) => { e.preventDefault(); void add() }} className="space-y-1">
            <label htmlFor="new-category" className="text-sm font-medium text-slate-700">Add a category</label>
            <div className="flex gap-2">
              <input
                id="new-category"
                value={newName}
                onChange={(e) => { setNewName(e.target.value); setAddError(null) }}
                maxLength={CATEGORY_NAME_MAX}
                placeholder="Uniforms"
                aria-invalid={Boolean(addError)}
                className={`${inputClass} ${invalidClass(Boolean(addError))}`}
              />
              <Button type="submit" loading={adding} className="shrink-0"><PlusIcon className="h-4 w-4" />Add</Button>
            </div>
            <FieldError message={addError} />
          </form>
        )}
      </div>
    </section>
  )
}

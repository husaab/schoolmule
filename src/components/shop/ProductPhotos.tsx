'use client'

// The product editor's photos: drop them in or choose them, and each goes up
// on its own with its progress while the rest of the editor stays in use.
// The first photo is the cover; arrows move a photo earlier or later;
// "Describe" sets the words a screen reader says; Remove asks first. For a
// product with options, "This shows…" ties a photo to one value ("Navy"):
// the shop shows it when a family chooses that value (slice 6).
//
// Photo changes save straight away (they are not part of the editor's Save).
// They run one at a time, in the order they were asked for, so an answer
// about the photos is never overtaken by an older one.

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowUpTrayIcon,
  ChatBubbleBottomCenterTextIcon,
  ExclamationTriangleIcon,
  PhotoIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { errorMessage } from '@/components/finance/format'
import { ALT_MAX, MAX_PHOTOS, PHOTO_ACCEPT, PHOTO_LIMIT, PHOTO_UPLOAD_FAILED, altProblem, fileSizeLabel, moveItem, planPhotoUploads } from '@/lib/shop'
import { photoTie, photoTieChoices, photoTieOffered, readTieValue, tieValue } from '@/lib/shopOptions'
import { deleteShopProductImage, getShopProduct, reorderShopProductImages, tieShopProductImage, updateShopProductImage, uploadShopProductImage } from '@/services/shopService'
import type { ProductOption, ShopImage } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { FieldError } from './shopUi'

interface Props {
  productId: string
  images: ShopImage[]
  /** The saved product's options: a photo can show one of their values. */
  options?: ProductOption[]
  /** Every photo change answers with the product's photos as the server now has them. */
  onImages: (images: ShopImage[]) => void
  /** How many uploads are waiting or going up, so leaving can ask first. */
  onPendingChange: (count: number) => void
}

type UploadPhase = 'waiting' | 'uploading' | 'processing' | 'failed'

interface Upload {
  id: string
  file: File
  name: string
  size: number
  preview: string
  progress: number
  phase: UploadPhase
  error: string | null
}

let uploadSeq = 0

const tileButton =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-slate-600 shadow-sm ring-1 ring-slate-200 transition-colors hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

export default function ProductPhotos({ productId, images, options = [], onImages, onPendingChange }: Props) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [refused, setRefused] = useState<{ name: string; message: string }[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [busyIds, setBusyIds] = useState<string[]>([])
  const [describing, setDescribing] = useState<ShopImage | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // The photos as the server last answered (the screen may be ahead of it
  // with a move still waiting): a queued move works from these when its turn comes.
  const serverImages = useRef(images)
  const fromServer = (list: ShopImage[]) => {
    serverImages.current = list
    onImages(list)
  }

  // One change at a time.
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const enqueue = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.current.then(fn, fn)
    chain.current = run.catch(() => undefined)
    return run
  }, [])

  const pending = useRef(0)
  const changePending = (delta: number) => {
    pending.current += delta
    onPendingChange(pending.current)
  }

  // Previews are freed when they're done with, and when the editor closes.
  const previews = useRef(new Set<string>())
  useEffect(() => {
    const urls = previews.current
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [])
  const dropPreview = (url: string) => {
    URL.revokeObjectURL(url)
    previews.current.delete(url)
  }

  const patchUpload = (id: string, patch: Partial<Upload>) =>
    setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...patch } : u)))

  const markBusy = (id: string, busy: boolean) =>
    setBusyIds((ids) => (busy ? [...ids, id] : ids.filter((x) => x !== id)))

  const runUpload = (item: Pick<Upload, 'id' | 'file' | 'preview'>) => {
    changePending(1)
    void enqueue(async () => {
      patchUpload(item.id, { phase: 'uploading', progress: 0, error: null })
      try {
        const res = await uploadShopProductImage(productId, item.file, {
          onProgress: (f) => patchUpload(item.id, { progress: f, phase: f >= 1 ? 'processing' : 'uploading' }),
        })
        fromServer(res.data.images)
        dropPreview(item.preview)
        setUploads((list) => list.filter((u) => u.id !== item.id))
      } catch (err) {
        patchUpload(item.id, { phase: 'failed', error: errorMessage(err, PHOTO_UPLOAD_FAILED) })
      } finally {
        changePending(-1)
      }
    })
  }

  const inFlight = uploads.filter((u) => u.phase !== 'failed').length
  const room = MAX_PHOTOS - images.length - inFlight

  const addFiles = (files: File[]) => {
    if (files.length === 0) return
    const plan = planPhotoUploads(files, images.length + inFlight)
    setRefused(plan.refused.map((r) => ({ name: r.file.name, message: r.message })))
    const items: Upload[] = plan.accepted.map((file) => {
      const preview = URL.createObjectURL(file)
      previews.current.add(preview)
      return { id: `u${++uploadSeq}`, file, name: file.name, size: file.size, preview, progress: 0, phase: 'waiting', error: null }
    })
    setUploads((list) => [...list, ...items])
    items.forEach(runUpload)
  }

  const retry = (u: Upload) => {
    if (room <= 0) return patchUpload(u.id, { error: PHOTO_LIMIT })
    patchUpload(u.id, { phase: 'waiting', progress: 0, error: null })
    runUpload(u)
  }

  const discard = (u: Upload) => {
    dropPreview(u.preview)
    setUploads((list) => list.filter((x) => x.id !== u.id))
  }

  /** After a change that failed, show the photos as the server has them. */
  const resync = () => {
    getShopProduct(productId).then((res) => fromServer(res.data.images)).catch(() => undefined)
  }

  const move = (image: ShopImage, delta: -1 | 1) => {
    const at = images.findIndex((x) => x.imageId === image.imageId)
    onImages(moveItem(images, at, delta))
    markBusy(image.imageId, true)
    void enqueue(async () => {
      const now = serverImages.current
      const ids = moveItem(now, now.findIndex((x) => x.imageId === image.imageId), delta).map((x) => x.imageId)
      try {
        const res = await reorderShopProductImages(productId, ids)
        fromServer(res.data.images)
      } catch (err) {
        notify(errorMessage(err, 'Could not move the photo'), 'error')
        resync()
      } finally {
        markBusy(image.imageId, false)
      }
    })
  }

  const askRemove = (image: ShopImage, index: number) =>
    setConfirm({
      title: 'Remove this photo?',
      subtitle: image.alt ?? undefined,
      icon: TrashIcon,
      tone: 'danger',
      message: index === 0 && images.length > 1 ? 'It’s the cover, so the next photo becomes the cover.' : 'It’s deleted from the product. You can upload it again later.',
      confirmLabel: 'Remove photo',
      onConfirm: () =>
        enqueue(async () => {
          const res = await deleteShopProductImage(productId, image.imageId)
          fromServer(res.data.images)
        }),
    })

  const describe = (image: ShopImage, alt: string) =>
    enqueue(async () => {
      const res = await updateShopProductImage(productId, image.imageId, alt.trim() || null)
      fromServer(res.data.images)
    })

  // "This shows…": the tile shows the choice at once; the server's answer settles it.
  const tieChoices = photoTieOffered(options) ? photoTieChoices(options) : []
  const tie = (image: ShopImage, text: string) => {
    const next = readTieValue(text)
    onImages(images.map((x) => (x.imageId === image.imageId ? { ...x, ...next } : x)))
    markBusy(image.imageId, true)
    void enqueue(async () => {
      try {
        const res = await tieShopProductImage(productId, image.imageId, next)
        fromServer(res.data.images)
      } catch (err) {
        notify(errorMessage(err, 'Could not save what the photo shows'), 'error')
        resync()
      } finally {
        markBusy(image.imageId, false)
      }
    })
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {images.map((image, i) => {
          const busy = busyIds.includes(image.imageId)
          const tied = photoTie(image, options)
          return (
            <figure key={image.imageId} className="space-y-1.5">
              <div className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {/* eslint-disable-next-line @next/next/no-img-element -- a photo from the shop's storage */}
                <img src={image.thumbUrl} alt={image.alt ?? ''} className={`h-full w-full object-cover ${busy ? 'opacity-60' : ''}`} />
                {i === 0 && (
                  <span className="absolute left-2 top-2 rounded-full bg-cyan-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">Cover</span>
                )}
                {tied && (
                  <span className="absolute right-2 top-2 max-w-[60%] truncate rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-teal-800 shadow-sm ring-1 ring-teal-200">
                    {tied.value}
                  </span>
                )}
                <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1">
                  <span className="flex gap-1">
                    <button type="button" className={tileButton} onClick={() => move(image, -1)} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`} title="Move earlier">
                      <ArrowLeftIcon className="h-4 w-4" />
                    </button>
                    <button type="button" className={tileButton} onClick={() => move(image, 1)} disabled={i === images.length - 1} aria-label={`Move photo ${i + 1} later`} title="Move later">
                      <ArrowRightIcon className="h-4 w-4" />
                    </button>
                  </span>
                  <span className="flex gap-1">
                    <button type="button" className={tileButton} onClick={() => setDescribing(image)} aria-label={`Describe photo ${i + 1}`} title="Describe it">
                      <ChatBubbleBottomCenterTextIcon className="h-4 w-4" />
                    </button>
                    <button type="button" className={`${tileButton} hover:text-rose-700`} onClick={() => askRemove(image, i)} aria-label={`Remove photo ${i + 1}`} title="Remove">
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </span>
                </div>
              </div>
              <figcaption className={`line-clamp-2 text-xs ${image.alt ? 'text-slate-600' : 'text-slate-400'}`}>
                {image.alt || 'Not described yet'}
              </figcaption>
              {tieChoices.length > 0 && (
                <select
                  value={tied ? tieValue(tied.index, tied.value) : ''}
                  onChange={(e) => tie(image, e.target.value)}
                  disabled={busy}
                  aria-label={`What photo ${i + 1} shows`}
                  className={`w-full truncate rounded-lg border bg-white py-1 pl-2 pr-7 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500 ${tied ? 'border-teal-200 font-medium text-teal-800' : 'border-slate-200 text-slate-500'}`}
                >
                  <option value="">This shows…</option>
                  {tieChoices.map((g) => (
                    <optgroup key={g.index} label={g.option}>
                      {g.values.map((v) => <option key={v} value={tieValue(g.index, v)}>{v}</option>)}
                    </optgroup>
                  ))}
                </select>
              )}
            </figure>
          )
        })}

        {uploads.map((u) => (
          <figure key={u.id} className="space-y-1.5">
            <div className={`relative aspect-square overflow-hidden rounded-xl border ${u.phase === 'failed' ? 'border-rose-200 bg-rose-50' : 'border-cyan-200 bg-cyan-50'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file */}
              <img src={u.preview} alt="" className="h-full w-full object-cover opacity-40" />
              <div className="absolute inset-0 flex flex-col justify-end gap-1.5 p-2.5" role="status" aria-live="polite">
                {u.phase === 'failed' ? (
                  <>
                    <p className="flex items-start gap-1 text-xs font-medium text-rose-700">
                      <ExclamationTriangleIcon className="h-4 w-4 shrink-0" />
                      {u.error}
                    </p>
                    <span className="flex gap-1">
                      <button type="button" className={tileButton} onClick={() => retry(u)} aria-label={`Try ${u.name} again`} title="Try again">
                        <ArrowPathIcon className="h-4 w-4" />
                      </button>
                      <button type="button" className={tileButton} onClick={() => discard(u)} aria-label={`Leave ${u.name} out`} title="Leave it out">
                        <XMarkIcon className="h-4 w-4" />
                      </button>
                    </span>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-medium text-cyan-900">
                      {u.phase === 'waiting' ? 'Waiting…' : u.phase === 'processing' ? 'Getting it ready…' : `Uploading ${Math.round(u.progress * 100)}%`}
                    </p>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/80">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r from-cyan-500 to-teal-500 transition-all ${u.phase === 'processing' ? 'animate-pulse' : ''}`}
                        style={{ width: `${u.phase === 'waiting' ? 0 : Math.max(4, Math.round(u.progress * 100))}%` }}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
            <figcaption className="truncate text-xs text-slate-500" title={u.name}>{u.name} · {fileSizeLabel(u.size)}</figcaption>
          </figure>
        ))}

        {room > 0 && (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(Array.from(e.dataTransfer.files)) }}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-3 text-center transition-colors ${
              images.length + uploads.length === 0 ? 'col-span-2 aspect-[2/1]' : 'aspect-square'
            } ${dragOver ? 'border-cyan-500 bg-cyan-50' : 'border-cyan-300 bg-white'}`}
          >
            <PhotoIcon className="h-7 w-7 text-cyan-400" aria-hidden="true" />
            <p className="text-sm font-medium text-cyan-800">
              {images.length + uploads.length === 0 ? 'Drop photos here, or ' : 'Drop more here, or '}
              <button type="button" onClick={() => inputRef.current?.click()} className="font-semibold text-cyan-700 underline decoration-cyan-300 underline-offset-2 hover:text-cyan-900">
                choose files
              </button>
            </p>
            <p className="text-xs text-slate-500">JPEG, PNG or WebP · up to 8 MB each</p>
            <input
              ref={inputRef}
              type="file"
              accept={PHOTO_ACCEPT}
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []))
                e.target.value = ''
              }}
            />
          </div>
        )}
      </div>

      {refused.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <ul className="min-w-0 flex-1 space-y-0.5">
            {refused.map((r, i) => (
              <li key={`${r.name}-${i}`} className="break-words"><span className="font-medium">{r.name}:</span> {r.message}</li>
            ))}
          </ul>
          <button type="button" onClick={() => setRefused([])} aria-label="Dismiss" className="rounded-lg p-1 text-amber-700 hover:bg-amber-100">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1 font-medium text-slate-600"><ArrowUpTrayIcon className="h-3.5 w-3.5" />{images.length} of {MAX_PHOTOS}</span>
        <span>
          {room <= 0 && uploads.every((u) => u.phase !== 'failed') ? 'That’s the most a product can have. Remove one to add another. ' : ''}
          The first is the cover. SchoolMule resizes them for you. Describe each photo for families who can’t see it.
        </span>
      </p>

      <DescribeModal image={describing} onClose={() => setDescribing(null)} onSave={describe} />
      <ConfirmActionModal request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

function DescribeModal({ image, onClose, onSave }: { image: ShopImage | null; onClose: () => void; onSave: (image: ShopImage, alt: string) => Promise<unknown> }) {
  return (
    <Modal isOpen={Boolean(image)} onClose={onClose} size="md" ariaLabel="Describe this photo">
      {image && <DescribeForm key={image.imageId} image={image} onClose={onClose} onSave={onSave} />}
    </Modal>
  )
}

function DescribeForm({ image, onClose, onSave }: { image: ShopImage; onClose: () => void; onSave: (image: ShopImage, alt: string) => Promise<unknown> }) {
  const [alt, setAlt] = useState(image.alt ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const problem = altProblem(alt)

  const save = async () => {
    if (problem) return setError(problem)
    setBusy(true)
    setError(null)
    try {
      await onSave(image, alt)
      onClose()
    } catch (err) {
      setError(errorMessage(err, 'Could not save the description'))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
      <ModalHeader title="Describe this photo" subtitle="What a screen reader says for families who can’t see it." icon={ChatBubbleBottomCenterTextIcon} />
      <ModalBody>
        {/* eslint-disable-next-line @next/next/no-img-element -- a photo from the shop's storage */}
        <img src={image.url} alt="" className="max-h-64 w-full rounded-xl border border-slate-200 bg-slate-50 object-contain" />
        <Field label="Description" htmlFor="photo-alt" hint={`Up to ${ALT_MAX} characters. Say what it shows, like “Navy polo shirt with the school crest”.`}>
          <input id="photo-alt" value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={ALT_MAX} autoFocus className={inputClass} />
          <FieldError message={error} />
        </Field>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" loading={busy}>Save description</Button>
      </ModalFooter>
    </form>
  )
}

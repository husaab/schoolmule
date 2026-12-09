'use client'

// Shop settings → Banner (slice 5): the picture across the top of the shop's
// home page, above its name. Drop a picture or choose one; it goes up with
// its progress while the rest of Settings stays in use, and saves at once
// (it isn't part of Save settings). A new picture replaces the old one;
// Remove asks first. The same file checks and sentences as a product photo.

import React, { useEffect, useRef, useState } from 'react'
import { ArrowPathIcon, ArrowUpTrayIcon, ExclamationTriangleIcon, PhotoIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { errorMessage } from '@/components/finance/format'
import { BANNER_HINT, BANNER_UPLOAD_FAILED, PHOTO_ACCEPT, fileSizeLabel, planBannerUpload } from '@/lib/shop'
import { deleteShopBanner, uploadShopBanner } from '@/services/shopService'
import type { ShopSettings } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { shopCard } from './shopUi'

interface Upload {
  file: File
  preview: string
  progress: number
  phase: 'uploading' | 'processing' | 'failed'
  error: string | null
}

export default function ShopBannerCard({ settings, onSettings }: { settings: ShopSettings; onSettings: (next: ShopSettings) => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [upload, setUpload] = useState<Upload | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // The local preview is freed when it's replaced, and when the page closes.
  const previewRef = useRef<string | null>(null)
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current) }, [])
  const dropPreview = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = null
  }

  const banner = settings.bannerUrl ?? null
  const busy = upload !== null && upload.phase !== 'failed'

  const send = async (file: File, preview: string) => {
    setUpload({ file, preview, progress: 0, phase: 'uploading', error: null })
    try {
      const res = await uploadShopBanner(file, {
        onProgress: (f) => setUpload((u) => (u && u.preview === preview ? { ...u, progress: f, phase: f >= 1 ? 'processing' : 'uploading' } : u)),
      })
      onSettings(res.data)
      setUpload(null)
      dropPreview()
      notify(banner ? 'Banner replaced' : 'Banner added. It’s at the top of your shop now.', 'success')
    } catch (err) {
      setUpload((u) => (u && u.preview === preview ? { ...u, phase: 'failed', error: errorMessage(err, BANNER_UPLOAD_FAILED) } : u))
    }
  }

  const choose = (files: File[]) => {
    if (busy || files.length === 0) return
    const plan = planBannerUpload(files)
    setRefused(plan.problem ? `${files[0].name}: ${plan.problem}` : null)
    if (!plan.file) return
    dropPreview()
    const preview = URL.createObjectURL(plan.file)
    previewRef.current = preview
    void send(plan.file, preview)
  }

  const discard = () => {
    dropPreview()
    setUpload(null)
  }

  const askRemove = () =>
    setConfirm({
      title: 'Remove the banner?',
      icon: TrashIcon,
      tone: 'danger',
      message: 'Your shop’s home page starts with its name again. You can add a banner any time.',
      confirmLabel: 'Remove banner',
      onConfirm: async () => {
        const res = await deleteShopBanner()
        onSettings(res.data)
        notify('Banner removed', 'success')
      },
    })

  const openPicker = () => inputRef.current?.click()

  const dropHandlers = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); if (!busy) setDragOver(true) },
    onDragLeave: () => setDragOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setDragOver(false); choose(Array.from(e.dataTransfer.files)) },
  }

  let picture: React.ReactNode
  if (upload) {
    picture = (
      <div className={`relative h-full w-full overflow-hidden rounded-xl border ${upload.phase === 'failed' ? 'border-rose-200 bg-rose-50' : 'border-cyan-200 bg-cyan-50'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the chosen file */}
        <img src={upload.preview} alt="" className="h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 flex flex-col justify-end gap-1.5 p-3" role="status" aria-live="polite">
          {upload.phase === 'failed' ? (
            <>
              <p className="flex items-start gap-1.5 text-sm font-medium text-rose-700">
                <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {upload.error}
              </p>
              <span className="flex gap-2">
                <button type="button" onClick={() => void send(upload.file, upload.preview)} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 hover:text-cyan-700">
                  <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />Try again
                </button>
                <button type="button" onClick={discard} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 hover:text-cyan-700">
                  <XMarkIcon className="h-4 w-4" aria-hidden="true" />Leave it
                </button>
              </span>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-cyan-900">
                {upload.phase === 'processing' ? 'Getting it ready…' : `Uploading ${Math.round(upload.progress * 100)}%`}
                <span className="ml-2 font-normal text-cyan-800/80">{fileSizeLabel(upload.file.size)}</span>
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/80">
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-cyan-500 to-teal-500 transition-all duration-200 motion-reduce:transition-none ${upload.phase === 'processing' ? 'motion-safe:animate-pulse' : ''}`}
                  style={{ width: `${Math.max(4, Math.round(upload.progress * 100))}%` }}
                />
              </div>
            </>
          )}
        </div>
      </div>
    )
  } else if (banner) {
    picture = (
      <div {...dropHandlers} className={`relative h-full w-full overflow-hidden rounded-xl border bg-slate-50 ${dragOver ? 'border-cyan-500 ring-2 ring-cyan-300' : 'border-slate-200'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the banner from the shop's storage */}
        <img src={banner} alt="Your shop’s banner" className="h-full w-full object-cover object-center" />
        {dragOver && <span className="absolute inset-0 flex items-center justify-center bg-cyan-50/80 text-sm font-semibold text-cyan-800">Drop to replace it</span>}
      </div>
    )
  } else {
    picture = (
      <button
        type="button"
        onClick={openPicker}
        {...dropHandlers}
        className={`flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-3 text-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${dragOver ? 'border-cyan-500 bg-cyan-50' : 'border-cyan-300 bg-white hover:bg-cyan-50/40'}`}
      >
        <PhotoIcon className="h-7 w-7 text-cyan-400" aria-hidden="true" />
        <span className="text-sm font-medium text-cyan-800">Drop a picture here, or <span className="font-semibold text-cyan-700 underline decoration-cyan-300 underline-offset-2">choose one</span></span>
        <span className="text-xs text-slate-500">JPEG, PNG or WebP · up to 8 MB</span>
      </button>
    )
  }

  return (
    <section className={`${shopCard} p-5`} aria-labelledby="shop-banner-title">
      {/* A phone reads what it is first; from md up the picture sits on the left. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[26rem_minmax(0,1fr)] md:gap-x-6 md:gap-y-3">
        <div className="md:col-start-2 md:row-start-1 md:self-end">
          <h2 id="shop-banner-title" className="text-base font-semibold text-slate-900">Banner</h2>
          <p className="mt-0.5 text-sm text-slate-500">A picture across the top of your shop’s home page, above its name. {BANNER_HINT}</p>
          <p className="mt-0.5 text-xs text-slate-500">It’s cropped to fill from the centre, a little taller on a phone.</p>
        </div>
        <div className="aspect-[3/1] w-full md:col-start-1 md:row-span-2 md:row-start-1">{picture}</div>
        <div className="space-y-2 md:col-start-2 md:row-start-2 md:self-start">
          <div className="flex flex-wrap gap-2">
            {banner ? (
              <>
                <Button variant="secondary" onClick={openPicker} disabled={busy} className="min-h-11 sm:min-h-0">
                  <ArrowUpTrayIcon className="h-4 w-4" aria-hidden="true" />Replace
                </Button>
                <Button variant="secondary" onClick={askRemove} disabled={busy} className="min-h-11 text-rose-700 hover:!bg-rose-50 sm:min-h-0">
                  <TrashIcon className="h-4 w-4" aria-hidden="true" />Remove
                </Button>
              </>
            ) : (
              <Button variant="secondary" onClick={openPicker} disabled={busy} className="min-h-11 sm:min-h-0">
                <ArrowUpTrayIcon className="h-4 w-4" aria-hidden="true" />Choose a picture
              </Button>
            )}
          </div>
          {refused && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{refused}</span>
              <button type="button" onClick={() => setRefused(null)} aria-label="Dismiss" className="rounded-lg p-0.5 text-amber-700 hover:bg-amber-100">
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          choose(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      <ConfirmActionModal request={confirm} onClose={() => setConfirm(null)} />
    </section>
  )
}

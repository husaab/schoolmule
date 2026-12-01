'use client'

// The shop's link as a QR code (GET /shop/settings/qr), under the link in Shop
// settings: Download (the SVG, for a newsletter or a sign) and Print poster
// (a page with the shop's name, the code and the link). A school without a
// link name has no code (404); then this shows nothing.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownTrayIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { QR_POSTER_PATH, qrFileName } from '@/lib/shopOrders'
import { getShopQr } from '@/services/shopOrdersService'
import type { ShopQr } from '@/services/types/shop'

/** The code as an image (never put into the page as markup). */
export const qrImageSrc = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** The shop's QR code, or null while it loads, when there is none, or when it didn't load. */
export function useShopQr(enabled: boolean): { qr: ShopQr | null; failed: boolean } {
  const [qr, setQr] = useState<ShopQr | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let live = true
    getShopQr()
      .then((res) => { if (live) setQr(res.data) })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [enabled])
  return { qr, failed }
}

export function downloadQr(qr: ShopQr, shopName: string) {
  const url = URL.createObjectURL(new Blob([qr.svg], { type: 'image/svg+xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = qrFileName(shopName)
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

const buttonClass =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:min-h-0'

export function ShopQrCard({ shopName }: { shopName: string }) {
  const { qr, failed } = useShopQr(true)
  if (failed) return null
  return (
    <div className="mt-4 flex items-center gap-4">
      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1.5">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element -- an SVG the server drew, shown as an image
          <img src={qrImageSrc(qr.svg)} alt={`QR code for ${shopName}`} className="h-full w-full" />
        ) : (
          <span className="h-full w-full rounded-lg bg-slate-100 motion-safe:animate-pulse" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 space-y-2">
        <p className="text-sm text-slate-600">A phone’s camera opens your shop from this code.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} disabled={!qr} onClick={() => qr && downloadQr(qr, shopName)}>
            <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />Download
            <span className="sr-only"> the QR code (SVG)</span>
          </button>
          <Link href={QR_POSTER_PATH} className={buttonClass}>
            <PrinterIcon className="h-4 w-4" aria-hidden="true" />Print poster
          </Link>
        </div>
      </div>
    </div>
  )
}

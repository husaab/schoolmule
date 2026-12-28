'use client'

// Shop → Settings → Print poster: the shop's name, its QR code and its link,
// large, on one page. Print opens the browser's dialog; only the poster prints.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownTrayIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { errorMessage } from '@/components/finance/format'
import { can } from '@/lib/permissions'
import { linkLabel } from '@/lib/shop'
import { getShopSettings } from '@/services/shopService'
import { useUserStore } from '@/store/useUserStore'
import PrintShell from './orders/PrintShell'
import { downloadQr, qrImageSrc, useShopQr } from './ShopQr'
import { ShopBack, shopCard } from './shopUi'
import PageHeader, { headerButton, headerPrimary } from '@/components/shell/PageHeader'

export default function ShopQrPoster() {
  const user = useUserStore((s) => s.user)
  const ready = !!user.id && can(user, 'shop')
  const { qr, failed } = useShopQr(ready)
  const [name, setName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ready) return
    let live = true
    getShopSettings()
      .then((res) => { if (live) setName(res.data.displayName) })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the shop')) })
    return () => { live = false }
  }, [ready])

  const header = (
    <PageHeader
      title="QR poster"
      back={<ShopBack href="/admin-panel/shop/settings">Shop settings</ShopBack>}
      actions={(
        <button type="button" disabled={!qr} onClick={() => qr && downloadQr(qr, name ?? 'Shop')} className={headerButton}>
          <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />Download
        </button>
      )}
      primary={(
        <button type="button" onClick={() => window.print()} disabled={!qr || !name} className={headerPrimary}>
          <PrinterIcon className="h-4 w-4" aria-hidden="true" />Print
        </button>
      )}
    />
  )

  return (
    <PrintShell header={header} toolbar={<p className="text-sm text-slate-500">Put it up by the office or on the noticeboard. A phone’s camera opens your shop.</p>} width="max-w-3xl" pageStyle="@page { size: portrait; margin: 15mm; }">
      {failed || error ? (
        <div className={`${shopCard} p-6 print:hidden`}>
          <p role="alert" className="text-sm text-slate-700">
            {error ?? 'Your shop has no link yet, so there’s no code to print.'}{' '}
            <Link href="/admin-panel/shop/settings" className="font-medium text-cyan-700 hover:underline">Back to Shop settings</Link>
          </p>
        </div>
      ) : (
        <section className={`${shopCard} flex flex-col items-center gap-6 px-6 py-10 text-center print:rounded-none print:border-0 print:py-0 print:shadow-none`} aria-label="Poster">
          <div className="h-2 w-24 rounded-full bg-accent print:hidden" aria-hidden="true" />
          {name ? (
            <h2 className="font-display text-3xl font-bold text-slate-900 sm:text-4xl print:text-5xl">{name}</h2>
          ) : (
            <span className="h-10 w-64 rounded-lg bg-slate-100 motion-safe:animate-pulse" aria-hidden="true" />
          )}
          <p className="text-lg text-slate-600 print:text-2xl">Scan to see what’s in the shop and order.</p>
          <div className="aspect-square w-full max-w-[22rem] rounded-2xl border-4 border-slate-900 bg-white p-4 print:max-w-[13cm]">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- an SVG the server drew, shown as an image
              <img src={qrImageSrc(qr.svg)} alt={`QR code for ${name ?? 'the shop'}`} className="h-full w-full" />
            ) : (
              <span className="block h-full w-full rounded-lg bg-slate-100 motion-safe:animate-pulse" aria-hidden="true" />
            )}
          </div>
          {qr && <p className="break-all text-xl font-semibold text-cyan-800 print:text-2xl print:text-slate-900">{linkLabel(qr.url)}</p>}
        </section>
      )}
    </PrintShell>
  )
}

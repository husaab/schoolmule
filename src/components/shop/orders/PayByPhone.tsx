'use client'

// "Pay by card on their phone" (slice 5), on the office's order screen for
// any unpaid order the family can pay by card now: the order page's QR code
// (the server's SVG, shown as an image, never as markup), Copy link, and
// Email the link when the order has an email. The family scans it and pays
// on their own phone with the embedded form; this screen shows it paid when
// the order is read again (Check for payment, or on its own while the office
// waits at the counter).
//
// The block asks for the link only while something is owed; when the server
// says the family can't pay by card now (NOTHING_OWED, PAYMENTS_UNAVAILABLE),
// it shows nothing.

import React, { useEffect, useState } from 'react'
import { ArrowPathIcon, DevicePhoneMobileIcon, EnvelopeIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { formatCents } from '@/lib/paymentField'
import { getShopOrderPayLink } from '@/services/shopOrdersService'
import type { OrderPayLink } from '@/services/types/shop'
import { CopyButton } from '../CopyLink'
import { qrImageSrc } from '../ShopQr'

export default function PayByPhone({
  orderId,
  orderNumber,
  balanceCents,
  email,
  front,
  checking,
  sending,
  onCheck,
  onEmail,
}: {
  orderId: string
  orderNumber: number
  balanceCents: number
  /** The order's email, or null (then there's no Email the link). */
  email: string | null
  /** Just made at the counter for "card on their phone": bigger, and first on the page. */
  front: boolean
  /** The order is being read again. */
  checking: boolean
  /** Email the link is on its way. */
  sending: boolean
  onCheck: () => void
  onEmail: (() => void) | null
}) {
  const [link, setLink] = useState<{ orderId: string; value: OrderPayLink | null } | null>(null)

  useEffect(() => {
    let live = true
    getShopOrderPayLink(orderId)
      .then((res) => { if (live) setLink({ orderId, value: res.data }) })
      // NOTHING_OWED, PAYMENTS_UNAVAILABLE or no answer: no block.
      .catch(() => { if (live) setLink({ orderId, value: null }) })
    return () => { live = false }
  }, [orderId])

  const loaded = link?.orderId === orderId ? link : null
  if (loaded && !loaded.value) return null
  const value = loaded?.value ?? null

  return (
    <section
      aria-labelledby="pay-by-phone"
      className={`flex flex-col gap-4 bg-gradient-to-br from-cyan-50/80 via-white to-teal-50/60 p-5 sm:flex-row sm:items-center sm:p-6 ${front ? 'sm:gap-6' : ''}`}
    >
      <div className={`flex shrink-0 items-center justify-center self-center rounded-2xl border border-cyan-200 bg-white p-2 shadow-sm ${front ? 'h-52 w-52 sm:h-48 sm:w-48' : 'h-32 w-32'}`}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- an SVG the server drew, shown as an image
          <img src={qrImageSrc(value.svg)} alt={`QR code to pay for order #${orderNumber}`} className="h-full w-full" />
        ) : (
          <span className="h-full w-full rounded-xl bg-slate-100 motion-safe:animate-pulse" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <h2 id="pay-by-phone" className={`flex items-center gap-2 font-semibold text-slate-900 ${front ? 'text-lg' : 'text-base'}`}>
            <DevicePhoneMobileIcon className="h-5 w-5 text-cyan-600" aria-hidden="true" />
            Pay by card on their phone
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            They scan this with their phone’s camera and pay {formatCents(balanceCents)} on their order page. This screen shows it paid when it’s checked again.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {value ? <CopyButton text={value.url} className="min-h-11 md:min-h-0" /> : <Button variant="secondary" disabled className="min-h-11 md:min-h-0">Copy link</Button>}
          {onEmail && email && (
            <Button variant="secondary" onClick={onEmail} loading={sending} className="min-h-11 md:min-h-0" title={`Emails ${email}`}>
              {!sending && <EnvelopeIcon className="h-4 w-4" aria-hidden="true" />}
              Email the link
            </Button>
          )}
          <Button variant="secondary" onClick={onCheck} disabled={checking} className="min-h-11 md:min-h-0">
            <ArrowPathIcon className={`h-4 w-4 ${checking ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
            Check for payment
          </Button>
        </div>
        {front && <p className="text-xs text-slate-500" aria-live="polite">Waiting for them to pay. It turns to Paid here on its own.</p>}
      </div>
    </section>
  )
}

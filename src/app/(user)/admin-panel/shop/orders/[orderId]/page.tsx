'use client'

// Shop → Orders → one order (shop permission). ?pay=1 (an order just made at
// the counter for "card on their phone") puts its QR code and link first,
// which reads the URL, so it needs a Suspense boundary.

import React, { Suspense } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import ShopOrderPanel from '@/components/shop/orders/ShopOrderPanel'

function OrderPage() {
  const params = useParams()
  const search = useSearchParams()
  const orderId = String(params.orderId ?? '')
  // Another order is another panel, never one holding the last order's ticks or note.
  return <ShopOrderPanel key={orderId} orderId={orderId} payFirst={search.get('pay') === '1'} />
}

export default function ShopOrderPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <OrderPage />
    </Suspense>
  )
}

'use client'

// Shop → Orders → one order (shop permission).

import React from 'react'
import { useParams } from 'next/navigation'
import ShopOrderPanel from '@/components/shop/orders/ShopOrderPanel'

export default function ShopOrderPage() {
  const params = useParams()
  const orderId = String(params.orderId ?? '')
  // Another order is another panel, never one holding the last order's ticks or note.
  return <ShopOrderPanel key={orderId} orderId={orderId} />
}

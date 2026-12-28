'use client'

// Shop → Orders (shop permission). The tab and the search are in the URL
// (?tab=ready&q=1042), so they are remembered, which needs a Suspense boundary.

import React, { Suspense } from 'react'
import ShopOrders from '@/components/shop/orders/ShopOrders'

export default function ShopOrdersPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <ShopOrders />
    </Suspense>
  )
}

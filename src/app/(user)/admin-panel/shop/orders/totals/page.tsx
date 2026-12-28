'use client'

// Shop → Orders → Totals by item (shop permission). The range is in the URL
// (?range=month, or ?from=…&to=…), so it is remembered, which needs Suspense.

import React, { Suspense } from 'react'
import ShopItemTotals from '@/components/shop/orders/ShopItemTotals'

export default function ShopItemTotalsPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <ShopItemTotals />
    </Suspense>
  )
}

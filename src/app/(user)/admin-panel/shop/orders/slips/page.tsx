'use client'

// Shop → Orders → Packing slips (shop permission): ?ids=a,b,c or ?status=new.
// Reads the query string, which needs a Suspense boundary.

import React, { Suspense } from 'react'
import PackingSlipsPage from '@/components/shop/orders/PackingSlipsPage'

export default function ShopPackingSlipsPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <PackingSlipsPage />
    </Suspense>
  )
}

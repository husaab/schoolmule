'use client'

// Shop → Products (shop permission). The tab is in the URL (?tab=draft), so
// it is remembered, which needs a Suspense boundary.

import React, { Suspense } from 'react'
import ShopProducts from '@/components/shop/ShopProducts'

export default function ShopProductsPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <ShopProducts />
    </Suspense>
  )
}

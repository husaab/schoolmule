import React, { Suspense } from 'react'
import ShopProductView from '@/components/shop/storefront/ShopProductView'

// A bundle's page reads ?change= (slice 7), which needs a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ShopProductView />
    </Suspense>
  )
}

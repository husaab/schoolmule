'use client'

// Shop → Hand out (shop.handout or shop). The grade, pickup / sent home and
// the search are in the URL (?grade=5&get=pickup&q=noor), so they are
// remembered, which needs a Suspense boundary.

import React, { Suspense } from 'react'
import ShopHandOut from '@/components/shop/handout/ShopHandOut'

export default function ShopHandOutPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <ShopHandOut />
    </Suspense>
  )
}

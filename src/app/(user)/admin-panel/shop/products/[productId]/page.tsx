'use client'

// Shop → Products → one product's editor (shop permission).

import React from 'react'
import { useParams } from 'next/navigation'
import ShopProductEditor from '@/components/shop/ShopProductEditor'

export default function ShopProductPage() {
  const params = useParams()
  const productId = String(params.productId ?? '')
  // A new product id is a new editor, never a reused one with another product's drafts.
  return <ShopProductEditor key={productId} productId={productId} />
}

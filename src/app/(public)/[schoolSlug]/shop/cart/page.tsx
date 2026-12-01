import type { Metadata } from 'next'
import ShopCartView from '@/components/shop/storefront/ShopCartView'

export const metadata: Metadata = { title: 'Your cart' }

export default function Page() {
  return <ShopCartView />
}

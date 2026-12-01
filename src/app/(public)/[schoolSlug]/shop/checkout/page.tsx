import type { Metadata } from 'next'
import ShopCheckoutView from '@/components/shop/storefront/ShopCheckoutView'

export const metadata: Metadata = { title: 'Checkout' }

export default function Page() {
  return <ShopCheckoutView />
}

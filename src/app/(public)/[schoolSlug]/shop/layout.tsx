import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ShopShell from '@/components/shop/storefront/ShopShell'
import { isPublicShopPath } from '@/lib/authRouting'
import { isWebsiteSection } from '@/lib/publicRoutes'

// A school's shop: /<school>/shop, a product, the cart and checkout. Like the
// public forms it is for the families the school sends here, not for search
// engines (the (public) layout says so too; said again here so it can't be
// lost). The shell loads the shop once for all four pages and keeps the cart.
export const metadata: Metadata = {
  title: 'Shop',
  robots: { index: false, follow: true },
}

export default async function ShopLayout({ children, params }: { children: React.ReactNode; params: Promise<{ schoolSlug: string }> }) {
  const { schoolSlug } = await params
  // Neither the website's sections nor the app's own (/admin-panel/shop/…) are a school.
  if (isWebsiteSection(schoolSlug) || !isPublicShopPath(`/${schoolSlug}/shop`)) notFound()
  return (
    <ShopShell key={schoolSlug} slug={schoolSlug}>
      {children}
    </ShopShell>
  )
}

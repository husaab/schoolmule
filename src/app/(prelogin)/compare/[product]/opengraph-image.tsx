import { COMPARISONS, comparison } from '@/components/marketing/compare'
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule beside another school system'

export function generateStaticParams() {
  return COMPARISONS.map((c) => ({ product: c.slug }))
}

export default async function Image({ params }: { params: Promise<{ product: string }> }) {
  const c = comparison((await params).product) ?? COMPARISONS[0]
  return ogImage({ title: `SchoolMule and ${c.product}:`, accent: 'which suits your school?', sub: 'Price, what each one does, and when to choose the other.' })
}

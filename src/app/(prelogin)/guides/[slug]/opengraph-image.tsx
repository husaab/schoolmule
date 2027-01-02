import { GUIDES, guide } from '@/components/marketing/guides'
import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'A SchoolMule guide for Ontario private schools'

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }))
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug) ?? GUIDES[0]
  return ogImage({ pill: 'A guide from SchoolMule', ...g.og })
}

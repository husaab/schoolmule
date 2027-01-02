import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'
import { FREE_THEN_LINE } from '@/lib/marketing/pricing'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule prices'

export default function Image() {
  return ogImage({ title: 'Simple prices for', accent: 'small schools.', sub: `${FREE_THEN_LINE}. Every feature in every plan.` })
}

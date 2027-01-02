import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule’s guides for small schools'

export default function Image() {
  return ogImage({ title: 'Guides for', accent: 'small schools.', sub: 'Starting a school, records, report cards and prices, in plain words.' })
}

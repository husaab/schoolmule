import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'The SchoolMule gradebook for small schools'

export default function Image() {
  return ogImage({ title: 'A gradebook that', accent: 'fills in the report card.', pill: 'For small schools, JK to Grade 8', sub: 'Type a mark once. SchoolMule does the rest.', image: '/marketing/screens/gradebook-class.jpg' })
}

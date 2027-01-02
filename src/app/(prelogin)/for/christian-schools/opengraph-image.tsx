import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule for Christian schools in Ontario'

export default function Image() {
  return ogImage({ title: 'Bible and Math,', accent: 'on the same report card.', pill: 'For Christian schools in Ontario', sub: 'Your own subjects beside Ontario’s, and one place for messages home.', image: '/marketing/screens/admin-calendar.jpg' })
}

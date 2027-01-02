import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule for Montessori schools in Ontario'

export default function Image() {
  return ogImage({ title: 'Keep your lesson records.', accent: 'Fix the office.', pill: 'For Montessori schools in Ontario', sub: 'Registration, attendance, family messages and staff hours in one place.', image: '/marketing/screens/admin-approvals.jpg' })
}

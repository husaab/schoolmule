import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule for micro-schools'

export default function Image() {
  return ogImage({ title: 'A very small school', accent: 'still has report cards.', pill: 'For schools with under 50 students', sub: 'Attendance, marks, report cards and messages, at one small price.', image: '/marketing/screens/teacher-dashboard.jpg' })
}

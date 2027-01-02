import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule for new schools in Ontario'

export default function Image() {
  return ogImage({ title: 'Open in September with your', accent: 'records ready.', pill: 'For schools opening in Ontario', sub: 'Registration, attendance, marks and report cards before your first day.', image: '/marketing/screens/teacher-attendance.jpg' })
}

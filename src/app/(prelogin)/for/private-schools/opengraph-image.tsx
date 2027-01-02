import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule for private schools in Ontario'

export default function Image() {
  return ogImage({ title: 'Private school software,', accent: 'made in Ontario.', pill: 'For private schools, JK to Grade 12', sub: 'Attendance, marks, report cards, registration and messages in one system.', image: '/marketing/screens/teacher-gradebook.jpg' })
}

import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'Report card software for small Ontario schools'

export default function Image() {
  return ogImage({ title: 'Report cards for', accent: 'small Ontario schools.', pill: 'For private schools, JK to Grade 8', sub: 'A whole class at once, from your teachers’ marks.', image: '/marketing/reports/report-card-grade5-p2.jpg' })
}

import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule for Ontario high schools'

export default function Image() {
  return ogImage({ title: 'Grades 9 to 12,', accent: 'credits to transcripts.', pill: 'For Ontario high schools', sub: 'Course codes, locked marks, secondary report cards and Ontario transcripts, beside attendance and messages.' })
}

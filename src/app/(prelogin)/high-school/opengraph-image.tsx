import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'SchoolMule for Ontario high schools, coming'

export default function Image() {
  return ogImage({ title: 'Grades 9 to 12', accent: 'are coming.', pill: 'Not ready yet', sub: 'Tell us what your Ontario high school needs, and hear first.' })
}

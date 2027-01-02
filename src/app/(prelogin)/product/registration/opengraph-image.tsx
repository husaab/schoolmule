import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'Online registration forms for private schools'

export default function Image() {
  return ogImage({ title: 'Online registration', accent: 'for private schools.', pill: 'For private schools, JK to Grade 8', sub: 'One link for families. No typing it in again for you.', image: '/marketing/screens/form-registration.jpg' })
}

import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'Free school timetable generator, made by SchoolMule'

export default function Image() {
  return ogImage({
    title: 'Free school',
    accent: 'timetable generator.',
    sub: 'Paste your week, get a clash-free timetable to print. 3 free, made by SchoolMule.',
  })
}

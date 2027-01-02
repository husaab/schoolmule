import { ogImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/marketing/og'

export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const alt = 'Compare school software'

export default function Image() {
  return ogImage({ title: 'Which one suits', accent: 'your school?', sub: 'SchoolMule beside DreamClass, Gradelink, Edsby and Google Classroom.' })
}

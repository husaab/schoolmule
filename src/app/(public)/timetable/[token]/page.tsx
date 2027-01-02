import type { Metadata } from 'next'
import SharedTimetable from '@/components/timetableGenerator/SharedTimetable'

// A timetable shared from the free generator (/timetable-generator): read only, no login. Kept out
// of search; the link back to the generator still counts.

export const metadata: Metadata = {
  title: 'Shared timetable',
  description: "A timetable shared from SchoolMule's free timetable generator, to look at and print.",
  robots: { index: false, follow: true },
}

export default async function SharedTimetablePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <SharedTimetable token={token} />
}

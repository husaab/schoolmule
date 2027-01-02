import type { Metadata } from 'next'
import JsonLd from '@/components/marketing/JsonLd'
import { Container } from '@/components/marketing/ui'
import GeneratorFlow from '@/components/timetableGenerator/GeneratorFlow'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'

// The free timetable generator: paste how the week works, check what was understood, get up to 3
// clash-free options to print, download and share. 3 free timetables, then SchoolMule.

export const metadata: Metadata = pageMetadata({
  title: 'Free school timetable generator',
  description:
    'Paste how your school week works and get a clash-free timetable in seconds, ready to print. 3 free timetables, made by SchoolMule.',
  path: '/timetable-generator',
})

export default function TimetableGeneratorPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Free timetable generator', path: '/timetable-generator' }])} />
      <section aria-label="Free timetable generator" className="bg-white pb-24 pt-28 sm:pt-32 lg:pt-36 print:p-0">
        <Container>
          <GeneratorFlow mode="public" />
        </Container>
      </section>
    </>
  )
}

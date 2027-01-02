import type { Metadata } from 'next'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import Faq, { type FaqItem } from '@/components/marketing/Faq'
import { TO } from '@/components/marketing/guides/links'
import JsonLd from '@/components/marketing/JsonLd'
import { Container, H2, Lead, Section } from '@/components/marketing/ui'
import GeneratorFlow from '@/components/timetableGenerator/GeneratorFlow'
import { breadcrumbSchema, pageMetadata } from '@/lib/marketing/seo'

// The free timetable generator: paste how the week works, check what was understood, get up to 3
// clash-free options to print, download and share. 3 free timetables, then SchoolMule.

export const metadata: Metadata = pageMetadata({
  title: 'Free School Timetable Generator',
  description:
    'Describe your school week in your own words and get a timetable with no clashes, ready to print or download. 3 free timetables, and no account to make.',
  path: '/timetable-generator',
})

// Under the tool, for people deciding whether to try it, and for search engines, which can't use it. It says what the
// tool's own words say (components/timetableGenerator/copy.ts): change both together.
const FAQ: FaqItem[] = [
  {
    q: 'Is it free?',
    a: 'Yes. You can make 3 timetables, and print, download and share them as often as you like. Nothing is charged, and we don’t ask for a card.',
  },
  {
    q: 'Do I need an account?',
    a: 'No password, and no SchoolMule account. Before your first timetable we ask for your email and send you a 6-digit code, so that your work is saved and you can come back to it.',
  },
  {
    q: 'What should I write?',
    a: 'The days and hours of school, your classes, your teachers and what each one teaches, how many lessons of each subject a week, and breaks. Then your rules, such as “Ms. Ahmed only works Monday to Thursday”. Lists, sentences and cells copied from a spreadsheet all work, and you can add a PDF or a photo.',
  },
  {
    q: 'What if my rules can’t all fit?',
    a: 'It tells you, and shows you the closest timetable it found with changes that would make it fit. A timetable that doesn’t fit doesn’t count as one of your 3.',
  },
  {
    q: 'Can I change it afterwards?',
    a: 'Yes. Drag a lesson to another time, and it warns you if something clashes. When you’re done, print it, download it as a PDF or for Excel, or share a link that people can open but not change.',
  },
  {
    q: 'Can I use it for something other than a school?',
    a: 'Yes. It also makes schedules for camps, events and conferences, and sports leagues.',
  },
]

export default function TimetableGeneratorPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Free timetable generator', path: '/timetable-generator' }])} />
      <section aria-label="Free timetable generator" className="bg-white pb-24 pt-28 sm:pt-32 lg:pt-36 print:p-0">
        <Container>
          <GeneratorFlow mode="public" />
        </Container>
      </section>

      <Section tone="mist" labelledBy="generator-faq-title" className="print:hidden">
        <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="grid content-start gap-5">
            <H2 id="generator-faq-title">A timetable without the whiteboard.</H2>
            <Lead>
              Write down how your week works, check that we understood, and pick from up to 3 timetables where no teacher, class or room is booked twice.
            </Lead>
          </div>
          <Faq items={FAQ} />
        </Container>
      </Section>
      <Section labelledBy="generator-next-title" className="print:hidden">
        <Container>
          <H2 id="generator-next-title" className="mb-8">More for small schools.</H2>
          <LinkCards links={[TO.privateSchools, TO.start, TO.reportCards]} />
        </Container>
      </Section>
    </>
  )
}

import type { Metadata } from 'next'
import { LinkCards } from '@/components/marketing/article/ArticlePage'
import { Bullets, DataTable } from '@/components/marketing/article/prose'
import type { FaqItem } from '@/components/marketing/Faq'
import { PhoneFrame, SampleData, ScreenFrame } from '@/components/marketing/frames'
import { TO } from '@/components/marketing/guides/links'
import { Points, PriceStrip, Questions, SchoolHero, Split } from '@/components/marketing/school/parts'
import { Accent, Container, H2, Lead, Section, TextLink } from '@/components/marketing/ui'
import { pageMetadata } from '@/lib/marketing/seo'

// Registration, for a school still printing its form. Its own part is the
// list of what to ask, and where each answer ends up.

const FROM = 'registration'

export const metadata: Metadata = pageMetadata({
  title: 'Online Registration Forms for Private Schools',
  description: 'Put your school’s registration form online, with signatures and documents. Accept a child, and their answers become a student record. Free for 30 days.',
  path: '/features/registration',
})

const ASK: [string, string, string][] = [
  ['The child’s name, birth date and grade', 'Text, a date and a list', 'The student’s record'],
  ['Ontario Education Number, if they have one', 'Text', 'The student’s record, and then the report card'],
  ['Home address', 'Text', 'The student’s record'],
  ['Each parent’s name, email and phone', 'Text, email and phone', 'The student’s contacts'],
  ['Someone to call in an emergency', 'Text and phone', 'The student’s contacts'],
  ['Allergies and medical notes', 'A longer answer', 'The student’s medical notes'],
  ['Birth certificate and immunization record', 'A photo or a file', 'Kept with the form'],
  ['Trips, photos and your school’s rules', 'Boxes to tick', 'Kept with the form'],
  ['A parent’s signature', 'Drawn with a finger, or typed', 'Kept with the words they signed, the date and the time'],
]

const STEPS = [
  { title: 'Match the questions once', text: 'SchoolMule suggests which question is the child’s name, which is the birth date, and so on. You check it once for each form.' },
  { title: 'Choose who you accepted', text: 'Pick the families, and each child becomes a student with their details filled in.' },
  { title: 'Undo it if it’s wrong', text: 'Chose the wrong ones? Take the import back, fix it, and do it again.' },
]

const ALSO = [
  { title: 'The same builder for every form', text: 'Trip permission, re-registration, a sign-up for the school play, or a form for your staff.' },
  { title: 'Each teacher’s own forms', text: 'Anyone on staff can make a form, and sees only the answers to their own. You choose who can open them all.' },
  { title: 'You can see what changed', text: 'If someone at the school changes an answer after a parent signed, the form says so.' },
]

const FAQ: FaqItem[] = [
  {
    q: 'Do families need an account to fill it in?',
    a: 'No. They open your link on any phone or computer, answer, sign and send.',
  },
  {
    q: 'Where do we put the form?',
    a: 'It has its own address, such as schoolmule.ca/your-school/registration. Put the link on your website, in an email or in a message to families.',
  },
  {
    q: 'We’re registering brothers and sisters. Is that one form or two?',
    a: 'One for each child. Each form becomes one student, so nothing has to be split up later.',
  },
  {
    q: 'Do families get an email when they send it?',
    a: 'Not yet. They see a page that says the school has received it. Tell them on the form when they will hear from you.',
  },
  {
    q: 'What about the students we already have?',
    a: 'They don’t need to register again. Bring them in from a spreadsheet, and use the form for new families.',
  },
]

export default function RegistrationPage() {
  return (
    <>
      <SchoolHero
        from={FROM}
        name="Online registration"
        path="/features/registration"
        under={{ name: 'Product', path: '/product' }}
        pill="For private schools, JK to Grade 8"
        title={<>Online registration for <Accent className="text-brand-ink">private schools.</Accent></>}
        lead="Build your own form and share one link. When you accept a child, their answers become a student record, and nobody types them in again."
      >
        <div className="flex items-start justify-center gap-6">
          <PhoneFrame src="/marketing/screens/form-phone.jpg" alt="A registration form on a phone, asking for the student’s name, date of birth and grade" priority sizes="280px" />
          <PhoneFrame src="/marketing/screens/form-phone-sign.jpg" alt="The end of the form: documents to add, a box to tick and a place to sign" sizes="280px" className="mt-14 max-sm:hidden" />
        </div>
        <SampleData className="mt-6 text-center" />
      </SchoolHero>

      <Section labelledBy="registration-ask-title" className="pt-10 sm:pt-12 lg:pt-16">
        <Container>
          <div className="grid max-w-3xl gap-5">
            <H2 id="registration-ask-title">What to ask, and where it goes.</H2>
            <Lead>A good starting list for a small school. Leave out anything you don’t need, because you’ll have to look after every answer you keep.</Lead>
          </div>
          <DataTable
            wide
            caption="What to ask on a registration form, how, and where SchoolMule keeps the answer"
            head={['Ask for', 'Kind of question', 'Where the answer goes']}
            rows={ASK}
          />
        </Container>
      </Section>

      <Split
        id="registration-build-title"
        tone="mist"
        title="Your form, in your words."
        media={
          <ScreenFrame
            src="/marketing/screens/form-registration.jpg"
            alt="A school’s registration form on a computer, with the first three questions"
            url="schoolmule.ca/brightwater/registration"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>Add questions, put them in order, and explain any of them in a line underneath.</Lead>
        <Bullets>
          <li>Text, dates, lists, boxes to tick, files and signatures</li>
          <li>A banner of your own at the top</li>
          <li>Keep it as a draft, open it, and close it when you’re full</li>
        </Bullets>
      </Split>

      <Split
        id="registration-list-title"
        flip
        title="Every family in one list."
        media={
          <ScreenFrame
            src="/marketing/screens/form-submissions.jpg"
            alt="Eight registrations, marked new, visit booked, accepted or waitlist"
            url="schoolmule.ca/admin-panel/forms/submissions"
            sizes="(min-width: 1024px) 580px, 100vw"
          />
        }
      >
        <Lead>Name your own steps, such as New, Visit booked, Accepted and Waitlist, and see where each family is.</Lead>
        <p className="max-w-xl leading-relaxed text-slate-600">
          Filter and sort by any answer, and download the list. If your board likes a Google Sheet, link one, and it stays up to date by itself.
        </p>
      </Split>

      <Section tone="mist" labelledBy="registration-import-title">
        <Container className="grid gap-12">
          <div className="grid max-w-3xl gap-5">
            <H2 id="registration-import-title">From accepted to enrolled.</H2>
            <Lead>This is the part that saves the typing.</Lead>
          </div>
          <Points three items={STEPS} />
        </Container>
      </Section>

      <Section labelledBy="registration-also-title">
        <Container className="grid gap-12">
          <H2 id="registration-also-title">More than registration.</H2>
          <Points three items={ALSO} />
          <TextLink href="/product">Everything SchoolMule does</TextLink>
        </Container>
      </Section>

      <PriceStrip from={FROM} title="As many forms as you like.">
        There’s no charge for each form or each family. Your price goes by the students you have, so a long waiting list doesn’t cost more.
      </PriceStrip>

      <Section labelledBy="registration-next-title">
        <Container>
          <H2 id="registration-next-title" className="mb-8">Read next.</H2>
          <LinkCards links={[TO.checklist, TO.newSchools, TO.makeReportCards]} />
        </Container>
      </Section>

      <Questions from={FROM} title="Questions schools ask about registration." items={FAQ} />
    </>
  )
}

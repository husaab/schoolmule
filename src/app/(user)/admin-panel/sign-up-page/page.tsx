'use client'

// Admin Panel → People → Sign-up page (users permission): the school's own
// sign-up address to hand out, and what happens when someone uses it.

import Link from 'next/link'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import Navbar from '@/components/navbar/Navbar'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD } from '@/components/shell/PageHeader'
import PageSection from '@/components/shell/PageSection'
import Sidebar from '@/components/sidebar/Sidebar'
import SignupShareCard from '@/components/signupShare/SignupShareCard'
import { useSignupSchool } from '@/hooks/useSignupSchools'
import { getSchoolSlug, userSchoolName } from '@/lib/schoolUtils'
import { useUserStore } from '@/store/useUserStore'

const WHO = [
  { who: 'Parents and guardians', how: 'Make an account with the email your school has on file, so you can match them to their children.' },
  { who: 'Teachers and staff', how: 'Make an account with their work email.' },
  { who: 'Students', how: 'Ask for an account. Once you approve them, they get an invitation.' },
]

const link = 'font-medium text-accent hover:text-accent-strong'

export default function SignUpPagePage() {
  const user = useUserStore((s) => s.user)
  const slug = user.schoolSlug ?? getSchoolSlug(user.school ?? '')
  const name = userSchoolName(user) ?? 'Your school'
  // A school the platform keeps off the public pages: its link opens nothing.
  const { school, pending, failed } = useSignupSchool(slug)
  const closed = !school && !pending && !failed

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Sign-up page" back={<AdminBackLink />} />
        <div className={`${PAGE_BODY} max-w-3xl space-y-8`}>
          <div>
            <p className={PAGE_LEAD}>
              Where families, staff and students join {name}.{!closed && ' Put the link in your newsletter, or print the poster for the front office.'}
            </p>
            {closed ? (
              <p className="flex items-start gap-2.5 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  Your sign-up page is switched off, so its link won’t open. <Link href="/contact-us" className="font-medium underline underline-offset-2">Ask SchoolMule to switch it on</Link>.
                  Until then, invite people from <Link href="/admin-panel/users" className="font-medium underline underline-offset-2">Users</Link>.
                </span>
              </p>
            ) : (
              <SignupShareCard slug={slug} schoolName={name} />
            )}
          </div>

          <PageSection title="Who can sign up">
            <dl>
              {WHO.map(({ who, how }) => (
                <div key={who} className="gap-4 border-b border-line py-3 text-sm sm:flex">
                  <dt className="w-48 shrink-0 font-medium text-slate-900">{who}</dt>
                  <dd className="text-slate-600">{how}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 max-w-[68ch] text-sm text-slate-600">
              Nobody sees anything until you approve them in <Link href="/admin-panel/approvals" className={link}>User Approvals</Link>.
              Administrators don’t sign up here: invite them from <Link href="/admin-panel/users" className={link}>Users</Link>.
            </p>
          </PageSection>
        </div>
      </main>
    </>
  )
}

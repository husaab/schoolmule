'use client'
// Help and contact: how to reach SchoolMule, and one form that already knows
// who is writing. For staff and parents; /contact-us forwards here.
// Help in the sidebar and the phone's bar opens it directly.
import Link from 'next/link'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD } from '@/components/shell/PageHeader'
import ContactDetails from '@/components/support/ContactDetails'
import SupportForm from '@/components/support/SupportForm'
import TourList from '@/components/tours/TourList'
import { showsSupportPhone } from '@/lib/supportContact'
import { useUserStore } from '@/store/useUserStore'

export default function SupportPage() {
  const role = useUserStore((s) => s.user.role)

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Help and contact" />
        <div className={`${PAGE_BODY} max-w-2xl`}>
          {role === 'PARENT' && (
            <p className={PAGE_LEAD}>
              This reaches SchoolMule, not your child’s school. For marks, absences or report cards,{' '}
              <Link href="/parent/messages" className="font-medium text-accent underline underline-offset-2">message the school</Link>.
            </p>
          )}
          <div className="space-y-8">
            <ContactDetails phone={showsSupportPhone(role)} />
            <SupportForm />
            {/* Parents have no What's New, where staff find their tours. */}
            {role === 'PARENT' && <TourList />}
          </div>
        </div>
      </main>
    </>
  )
}

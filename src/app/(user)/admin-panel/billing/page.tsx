'use client'
// Admin Panel → School setup → Plan and billing (full admins). Listed only for
// a school that pays here; a school from before plans never sees it.

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import PlanAndBilling from '@/components/billing/PlanAndBilling'
import Navbar from '@/components/navbar/Navbar'
import PageHeader, { PAGE, PAGE_BODY } from '@/components/shell/PageHeader'
import Sidebar from '@/components/sidebar/Sidebar'

function BillingPage() {
  // Nobody leaves this page to pay. Only a bank that makes Stripe's form leave it
  // ends here: with ?done=1 from paying, with ?card=1 from a new card.
  const params = useSearchParams()
  const cameBack = params.get('done') === '1' ? 'paid' : params.get('card') === '1' ? 'card' : null
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Plan and billing" back={<AdminBackLink />} />
        <div className={`${PAGE_BODY} max-w-5xl`}>
          <PlanAndBilling cameBack={cameBack} />
        </div>
      </main>
    </>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<main className={PAGE} />}>
      <BillingPage />
    </Suspense>
  )
}

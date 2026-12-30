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
  // Stripe's payment page comes back here with ?done=1 (its Back link without it).
  const justPaid = useSearchParams().get('done') === '1'
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Plan and billing" back={<AdminBackLink />} />
        <div className={`${PAGE_BODY} max-w-5xl`}>
          <PlanAndBilling justPaid={justPaid} />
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

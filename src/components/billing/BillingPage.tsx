'use client'
// Admin Panel → School setup → Plan and billing (full admins). Listed only for
// a school that pays here; a school from before plans never sees it. Drawn at
// two addresses: /admin-panel/billing in the menus, and /billing for coming in
// from outside (lib/billing BILLING_WEB_PATH says why).

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import Navbar from '@/components/navbar/Navbar'
import PageHeader, { PAGE, PAGE_BODY } from '@/components/shell/PageHeader'
import Sidebar from '@/components/sidebar/Sidebar'
import PlanAndBilling from './PlanAndBilling'

function Page() {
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

export default function BillingPage() {
  return (
    <Suspense fallback={<main className={PAGE} />}>
      <Page />
    </Suspense>
  )
}

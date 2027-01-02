'use client'
// Admin Panel → Activity log: what people at the school changed, and who
// signed in. Full administrators only; nothing here changes anything. The
// view and its filters live in the URL (?view=sign-ins).

import { Suspense } from 'react'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import ChangesView from '@/components/activity/ChangesView'
import SignInsView from '@/components/activity/SignInsView'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import Segmented from '@/components/shared/Segmented'
import PageHeader, { PAGE, PAGE_BODY } from '@/components/shell/PageHeader'
import { useFilterParams } from '@/hooks/useFilterParams'

function ActivityContent() {
  const { get, setParams } = useFilterParams()
  const signIns = get('view') === 'sign-ins'
  return (
    <div className={PAGE_BODY}>
      <Segmented
        label="What to show"
        options={[{ id: 'changes', label: 'Changes' }, { id: 'sign-ins', label: 'Sign-ins' }]}
        value={signIns ? 'sign-ins' : 'changes'}
        onChange={(id) => setParams({ view: id === 'sign-ins' ? id : null })}
        className="mb-5"
      />
      {signIns ? <SignInsView /> : <ChangesView />}
    </div>
  )
}

export default function ActivityPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Activity log" back={<AdminBackLink />} />
        <Suspense fallback={null}>
          <ActivityContent />
        </Suspense>
      </main>
    </>
  )
}

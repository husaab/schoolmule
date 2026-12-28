'use client';

import BackLink from '@/components/shared/BackLink';
import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import StatusManager from '@/components/registration/Statuses/StatusManager';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import PageHeader, { PAGE_BODY, PAGE_LEAD, headerBack } from '@/components/shell/PageHeader'

export default function SubmissionStatusesPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title="Statuses"
          back={<BackLink to="/admin-panel/forms/submissions" className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" /> Form Submissions</BackLink>}
        />
        <div className={`${PAGE_BODY} max-w-3xl`}>
          <p className={PAGE_LEAD}>Track where each submission is in your process. Add your own alongside the built-in ones.</p>

          <StatusManager />
        </div>
      </main>
    </>
  );
}

'use client';

import Navbar from '@/components/navbar/Navbar';
import Sidebar from '@/components/sidebar/Sidebar';
import StatusManager from '@/components/registration/Statuses/StatusManager';
import PageHeader, { PAGE_BODY, PAGE_LEAD } from '@/components/shell/PageHeader'
import HeaderBack from '@/components/shell/HeaderBack'

export default function SubmissionStatusesPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title="Statuses"
          back={<HeaderBack to="/admin-panel/forms/submissions">Form Submissions</HeaderBack>}
        />
        <div className={`${PAGE_BODY} max-w-3xl`}>
          <p className={PAGE_LEAD}>Track where each submission is in your process. Add your own alongside the built-in ones.</p>

          <StatusManager />
        </div>
      </main>
    </>
  );
}

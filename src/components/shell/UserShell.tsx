'use client'
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import AuthGuard from '@/components/AuthGuard';
import { PageTone } from '@/components/shell/areas';
import Notification from '@/components/shared/notification';
import ImpersonationBar from '@/components/impersonation/ImpersonationBar';
import { Analytics } from "@vercel/analytics/next"
import ClientErrorReporter from '@/components/observe/ClientErrorReporter';
import StudentProfileHost from '@/components/student/profile/StudentProfileHost';
import SchoolNotice from '@/components/billing/SchoolNotice';
import TourHost from '@/components/tours/TourHost';
import SeenAtSchoolPing from '@/components/staffCheckIn/SeenAtSchoolPing';

// Muley, the assistant: loaded after the page, so it adds nothing to a page's first load.
// The Media Library's uploads, going on over any page; nothing until a file is added.
const UploadTray = dynamic(() => import('@/components/media-library/UploadTray'), { ssr: false });
const MuleyHost = dynamic(() => import('@/components/muley/MuleyHost'), { ssr: false });

// Everything inside the app (signed-in pages, sign-in and sign-up): the auth
// guard and the app-wide overlays. app/(user)/layout.tsx wraps it so the
// layout can stay a server component and set the pages' robots rule.
export default function UserShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // data-app: the app's own colours and corners (globals.css).
    <div data-app="">
      <Notification />
      <PageTone />
      <Analytics />
      <ClientErrorReporter />
      <AuthGuard>
        {/* About the school's plan, above every page. Most schools never have it. */}
        <SchoolNotice />
        {children}
        {/* The student profile modal, opened over any page by ?profile=. useSearchParams needs Suspense. */}
        <Suspense fallback={null}>
          <StudentProfileHost />
        </Suspense>
        {/* Staff on the school network are noted as seen at school (history only). */}
        <SeenAtSchoolPing />
        <UploadTray />
        {/* Guided tours: the New card, spotlight steps and the paused pill. */}
        <TourHost />
        {/* Muley's panel (hidden unless switched on for the school). Its button is in each page's title row: AskMuley. */}
        <MuleyHost />
      </AuthGuard>
      <ImpersonationBar />
    </div>
  );
}

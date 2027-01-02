'use client'
// The bar at the top of a phone or a small tablet: the menu, the school, help,
// messages and Muley. From lg there is no bar. The sidebar holds all of it,
// and each page's own title row is at the top (shell/PageHeader). It is still
// mounted there, because the messages button runs the unread poll.

import { FC } from 'react';
import Link from 'next/link';
import { Bars3Icon, QuestionMarkCircleIcon } from '@heroicons/react/24/outline';
import { useSidebarStore } from '@/store/useSidebarStore';
import { useUserStore } from '@/store/useUserStore';
import { trialLineFor } from '@/lib/schoolSetup';
import { userSchoolName } from '@/lib/schoolUtils';
import TrialLine from '@/components/billing/TrialLine';
import SchoolLogo from '@/components/branding/SchoolLogo';
import InboxBell from '@/components/messaging/InboxBell';
import AskMuley from '@/components/muley/AskMuley';
import { usePastYear } from '@/hooks/useSchoolYears';

const NavBar: FC = () => {
  const toggleSidebar = useSidebarStore((s) => s.toggleSidebar);
  const user = useUserStore((state) => state.user);
  const past = usePastYear();
  const trial = trialLineFor(user, new Date());

  return (
    <nav aria-label="Top" data-shell-bar="" className="fixed inset-x-0 top-0 z-[55] flex h-14 items-center gap-1 phone-bar px-1.5 lg:hidden print:hidden">
      <button
        type="button"
        onClick={toggleSidebar}
        className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-600 transition-colors hover:bg-fill hover:text-slate-900"
        aria-label="Menu"
      >
        <Bars3Icon className="h-6 w-6" />
      </button>
      <SchoolLogo schoolCode={user?.school ?? null} logoUrl={user?.schoolLogoUrl} name={user?.schoolName} size={40} mark />
      <div className="ml-1.5 min-w-0 flex-1">
        <p className="truncate text-sm font-medium leading-5 text-slate-900">{(user && userSchoolName(user)) || 'SchoolMule'}</p>
        {past ? (
          <p className="truncate text-xs leading-4 text-amber-700">{past.label}{past.note && `, ${past.note}`}</p>
        ) : trial && (
          <TrialLine text={trial} className="block w-fit max-w-full truncate text-xs leading-4" />
        )}
      </div>
      <Link href="/support" aria-label="Help" title="Help" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-600 transition-colors hover:bg-fill hover:text-slate-900">
        <QuestionMarkCircleIcon className="h-6 w-6" />
      </Link>
      <InboxBell />
      <AskMuley variant="icon" />
    </nav>
  );
};

export default NavBar;

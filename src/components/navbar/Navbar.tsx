'use client'
import { FC, useState, useEffect } from 'react';
import Link from 'next/link';
import NavLinks from './navlinks/Navlinks';
import { Bars3Icon } from '@heroicons/react/24/outline';
import { useSidebarStore } from '@/store/useSidebarStore';
import { useUserStore } from '@/store/useUserStore';
import { userSchoolName } from '@/lib/schoolUtils';
import SchoolLogo from '@/components/branding/SchoolLogo';
import SchoolYearSelector from './SchoolYearSelector';
import PastYearBanner from './PastYearBanner';
import ScheduleMenu from '@/components/schedulePlanner/ScheduleMenu';
import InboxBell from '@/components/messaging/InboxBell';
import ViewSwitcher from './ViewSwitcher';
import Avatar from '@/components/avatar/Avatar';
import HelpMenu from '@/components/tours/HelpMenu';

const NavBar: FC = () => {
  const [scrolled, setScrolled] = useState<boolean>(false);
  const { toggleSidebar } = useSidebarStore();
  const user = useUserStore((state) => state.user);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.pageYOffset > 10);
    handleScroll();
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      <nav
        className={`
          fixed top-0 right-0 left-0 lg:left-72 z-[55]
          transition-all duration-300 ease-out
          ${scrolled
            ? 'bg-white/95 backdrop-blur-md shadow-sm border-b border-slate-100'
            : 'bg-white border-b border-slate-100'
          }
        `}
      >
        <div className="flex justify-between items-center h-20 px-4 lg:px-8">
          {/* Mobile: Hamburger + School Name */}
          <div className="flex items-center gap-4">
            <button
              onClick={toggleSidebar}
              className="lg:hidden p-2.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Toggle sidebar"
            >
              <Bars3Icon className="h-6 w-6" />
            </button>

            {/* School Identity — logo mark + name / page context */}
            <div className="hidden sm:flex items-center gap-3">
              <SchoolLogo schoolCode={user?.school ?? null} logoUrl={user?.schoolLogoUrl} name={user?.schoolName} size={52} />
              <div>
                <h1 className="text-lg font-semibold text-slate-900">
                  {(user && userSchoolName(user)) || 'SchoolMule'}
                </h1>
                {/* Portal label; becomes the view switcher for staff who are also parents */}
                <ViewSwitcher variant="label" />
              </div>
            </div>
          </div>

          {/* Right Side - Actions & User */}
          <div className="flex items-center gap-3">
            {/* Past-year indicator (inline so it never overlaps page content) */}
            <PastYearBanner />

            {/* Tours, Help & Support and Contact */}
            <HelpMenu />

            {/* Messages — reachable from every page, for every role */}
            <InboxBell />

            {/* Today's schedule — reachable from every page */}
            <ScheduleMenu />

            {/* Desktop School Year Selector */}
            <div className="hidden lg:block">
              <SchoolYearSelector />
            </div>

            {/* Desktop Nav Links */}
            <div className="hidden lg:block">
              <NavLinks />
            </div>

            {/* User Avatar (Mobile) */}
            <Link
              href="/settings"
              aria-label="Account settings"
              className="lg:hidden rounded-full transition-shadow hover:shadow-md"
            >
              <Avatar
                name={user?.fullName || user?.username || 'You'}
                avatar={user?.avatar}
                photoUrl={user?.photoUrl}
                size={36}
              />
            </Link>
          </div>
        </div>
      </nav>
    </>
  );
};

export default NavBar;

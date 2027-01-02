'use client'
// The app's sidebar for staff and parents: docked from lg, a drawer on a phone
// (opened from Navbar). There is no bar above the page from lg, so the school,
// the year, today's schedule, help and the account are all here.
import { usePathname } from 'next/navigation';
import {
  Cog6ToothIcon,
  XMarkIcon,
  HomeIcon,
  UserGroupIcon,
  AcademicCapIcon,
  BookOpenIcon,
  ClipboardDocumentCheckIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  ShieldCheckIcon,
  DocumentChartBarIcon,
  PresentationChartLineIcon,
  UserCircleIcon,
  IdentificationIcon,
  QuestionMarkCircleIcon,
  SparklesIcon,
  TrophyIcon,
  PencilSquareIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  ClockIcon,
  InboxIcon,
  BanknotesIcon,
  ShoppingBagIcon,
  PhotoIcon,
  RocketLaunchIcon
} from '@heroicons/react/24/outline';
import { useEffect } from 'react';
import { useUserStore } from '@/store/useUserStore'
import { MEDIA_ASK_MS, mediaOwner, useMediaLibraryStore } from '@/store/useMediaLibraryStore';
import { useStaffDirectoryStore } from '@/store/useStaffDirectoryStore';
import { useSidebarStore } from '@/store/useSidebarStore'
import { usePatchNotesStore } from '@/store/usePatchNotesStore'
import { useRegistrationStore } from '@/store/useRegistrationStore'
import { useMessagingStore } from '@/store/useMessagingStore'
import { useShopOrdersStore } from '@/store/useShopOrdersStore'
import { useShopHandoutStore } from '@/store/useShopHandoutStore'
import { HANDOUT_PATH } from '@/lib/shopOrders'
import { currentOfficeEvents, officeMeetingsHref, useMeetingsStore, upcomingMeetingCount } from '@/store/useMeetingsStore'
import { inboxBadgeCount, inboxBadgeLabel } from '@/components/messaging/formatters'
import { getNewSubmissionCount } from '@/services/registrationService'
import ChildSwitcher from '@/components/parent/ChildSwitcher'
import ScheduleMenu from '@/components/schedulePlanner/ScheduleMenu'
import { ViewSwitchRow } from '@/components/navbar/ViewSwitcher'
import AccountMenu from './AccountMenu'
import SchoolMuleHome from '@/components/branding/SchoolMuleHome'
import { MenuList, useMenuSection } from './MenuList'
import SchoolMenu from './SchoolMenu'
import { NavItem, NavRule, NavSection, SubNavGroup, SubNavItem } from './rows'
import { useListImportOn } from '@/hooks/useListImportOn'
import { useParentClassesSeen } from '@/lib/parentClassesSeen'
import { GET_STARTED_PATH, roleHome } from '@/lib/authRouting'
import { accessInfo, canOpenPath } from '@/lib/permissions'
import { ADMIN_PANEL_OVERVIEW, adminPanelNavFor } from '@/lib/adminPanelNav'
import { billingPageShows, menuPath } from '@/lib/billing'
import { getStartedShows } from '@/lib/schoolSetup'
import { PARENT_PAYMENTS_ENABLED, PARENT_PAYMENTS_PATH } from '@/lib/parentPayments'
import { PARENT_SHOP_PATH, shopEntryShows } from '@/lib/parentShop'
import { PARENT_PHOTOS_PATH, parentAlbumsOwner, useParentAlbumsStore } from '@/store/useParentAlbumsStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { parentShopOwner, useParentShopStore } from '@/store/useParentShopStore'

interface NavLink {
  href: string;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}

// Staff main links. Each shows only when its page opens for the user
// (lib/permissions ROUTE_RULES), so a link can never lead to a bounce.
const teacherLinks: NavLink[] = [
  { href: '/dashboard', label: 'Dashboard', icon: HomeIcon },
  { href: '/students', label: 'Students', icon: UserGroupIcon },
  { href: '/classes', label: 'Classes', icon: AcademicCapIcon },
  { href: '/messages', label: 'Messages', icon: InboxIcon },
  // Only where the school has it (useMediaLibraryStore).
  { href: '/media-library', label: 'Media Library', icon: PhotoIcon },
  { href: '/analytics', label: 'Analytics', icon: PresentationChartLineIcon },
];

// First of all for a new school's full admins, until they hide the checklist.
const getStartedLink: NavLink = { href: GET_STARTED_PATH, label: 'Get started', icon: RocketLaunchIcon };

const parentLinks: NavLink[] = [
  { href: '/parent/dashboard', label: 'Overview', icon: HomeIcon },
  { href: '/parent/classes', label: 'Classes', icon: AcademicCapIcon },
  { href: '/parent/grades', label: 'Grades', icon: BookOpenIcon },
  { href: '/parent/messages', label: 'Messages', icon: InboxIcon },
  // Photo albums the school shared with them: shown while there is one (useParentAlbumsStore).
  { href: PARENT_PHOTOS_PATH, label: 'Photos', icon: PhotoIcon },
  { href: '/parent/attendance', label: 'Attendance', icon: ClipboardDocumentCheckIcon },
  { href: '/parent/calendar', label: 'Calendar', icon: CalendarDaysIcon },
  { href: '/parent/feedback', label: 'Feedback', icon: ChatBubbleLeftRightIcon },
  { href: '/parent/report-cards', label: 'Report Cards', icon: DocumentChartBarIcon },
  // The school's shop and My orders: shown while the shop is open or the parent has an order (useParentShopStore).
  { href: PARENT_SHOP_PATH, label: 'Shop', icon: ShoppingBagIcon },
  { href: '/parent/staff', label: 'Staff Directory', icon: UserGroupIcon },
  // What the family owes: built, switched off until schools are ready (src/lib/parentPayments.ts).
  ...(PARENT_PAYMENTS_ENABLED ? [{ href: PARENT_PAYMENTS_PATH, label: 'Payments', icon: BanknotesIcon }] : []),
];

const Sidebar = () => {
  const pathname = menuPath(usePathname());
  const user = useUserStore(s => s.user);
  const { isOpen: sidebarOpen, closeSidebar } = useSidebarStore();
  const hasUnread = usePatchNotesStore((s) => s.hasUnread);

  const newSubmissionCount = useRegistrationStore((s) => s.newSubmissionCount);
  const setNewSubmissionCount = useRegistrationStore((s) => s.setNewSubmissionCount);
  const inboxCount = useMessagingStore((s) => inboxBadgeCount(s.summary));
  const inboxLabel = useMessagingStore((s) => inboxBadgeLabel(s.summary, user?.role === 'PARENT'));
  // A small "New" pill beside a parent's Classes link until they first open the page.
  const parentClassesSeen = useParentClassesSeen();

  // What this user may open (lib/permissions): every item below asks the
  // same rules the router enforces.
  const allowed = (href: string) => canOpenPath(href, user);
  const isStaff = accessInfo(user).staff;
  const isAttendancePath = pathname.startsWith('/attendance');
  const isReportCardPath = pathname.startsWith('/report-cards');
  const isRegistrationPath = pathname.startsWith('/admin-panel/forms');
  const isShopPath = pathname.startsWith('/admin-panel/shop');
  const isSchoolSchedulePath = pathname === '/school-schedule';
  const isFinancePath = pathname.startsWith('/finance');

  const canForms = allowed('/admin-panel/forms');
  const canShop = allowed('/admin-panel/shop/products');
  // New shop orders: the count beside Shop (lib/shopOrders, GET /shop/summary).
  const newShopOrders = useShopOrdersStore((s) => s.newOrders);
  const loadShopOrders = useShopOrdersStore((s) => s.load);
  // Someone who may only hand out (shop.handout): Shop → Hand out and nothing else of the shop, with
  // the count of orders waiting from the Hand out list (they can't read the shop's summary).
  const handOutOnly = !canShop && allowed(HANDOUT_PATH);
  const handoutOwner = user?.id ? `${user.id}:${user.role}:${user.school}` : null;
  const handoutWaiting = useShopHandoutStore((s) => (s.owner === handoutOwner ? s.waiting : null));
  const loadHandout = useShopHandoutStore((s) => s.load);
  const canFinance = allowed('/finance/tuition');
  const canGeneralAttendance = allowed('/attendance/general');
  const canClassAttendance = allowed('/attendance/class');
  const canReports = allowed('/reports');
  const canStudentViews = allowed('/student-views');
  const canStudentNotes = allowed('/student-notes');
  const canReportCards = allowed('/report-cards');
  const hasToolsBlock = canGeneralAttendance || canClassAttendance || canReports || canStudentNotes || canStudentViews || canReportCards;
  const listImport = useListImportOn();
  const adminPanel = adminPanelNavFor(user, { listImport, billing: billingPageShows(user), highSchool: Boolean(user.highSchool) });
  const showAdminPanel = adminPanel.show;
  // Parent–teacher meetings: Meetings (parents), My Meetings (teachers) and
  // the office's Meetings (Setup and the Meetings tab) appear only while there is
  // something to book, meet or set up.
  const meetingParentEvents = useMeetingsStore((s) => s.parentEvents);
  const meetingTeacherEvents = useMeetingsStore((s) => s.teacherEvents);
  const loadMeetings = useMeetingsStore((s) => s.load);
  const meetingsOpen = meetingParentEvents.some((e) => e.phase === 'open');
  const myMeetingCount = upcomingMeetingCount(meetingTeacherEvents);
  const canMeetingsOffice = user?.role !== 'PARENT' && allowed('/admin-panel/parent-teacher-meetings');
  const loadOfficeMeetings = useMeetingsStore((s) => s.loadOffice);
  const officeMeetings = currentOfficeEvents(useMeetingsStore((s) => s.officeEvents));
  const officeHref = officeMeetingsHref(officeMeetings);
  const officeOpen = officeMeetings.some((e) => e.status === 'open');
  const meetingLinks: NavLink[] = [
    ...(meetingTeacherEvents.some((e) => e.takingPart) ? [{ href: '/my-meetings', label: 'My Meetings', icon: ClockIcon }] : []),
    ...(canMeetingsOffice && officeMeetings.length ? [{ href: officeHref, label: 'Meetings', icon: ClockIcon }] : []),
  ];
  // A school that keeps its staff directory for staff: no Staff Directory for families.
  const staffDirectoryHidden = useStaffDirectoryStore((st) => st.school === user?.school && st.visibleToFamilies === false);
  const loadStaffDirectory = useStaffDirectoryStore((st) => st.load);
  // The shop's entry: the server's answer for this very account (never the last one's).
  const parentShopShows = useParentShopStore((st) => st.owner === parentShopOwner(user) && shopEntryShows(st.shop));
  const loadParentShop = useParentShopStore((st) => st.load);
  const yearId = useSchoolYearStore((st) => st.selectedYearId);
  const parentHasAlbums = useParentAlbumsStore((st) => st.owner === parentAlbumsOwner(user, yearId) && (st.albums?.length ?? 0) > 0);
  const loadParentAlbums = useParentAlbumsStore((st) => st.load);
  const familyLinks = parentLinks.filter((l) =>
    (l.href !== '/parent/staff' || !staffDirectoryHidden) && (l.href !== PARENT_SHOP_PATH || parentShopShows) && (l.href !== PARENT_PHOTOS_PATH || parentHasAlbums));
  const parentMain: NavLink[] = meetingParentEvents.length
    ? [familyLinks[0], { href: '/parent/meetings', label: 'Meetings', icon: ClockIcon }, ...familyLinks.slice(1)]
    : familyLinks;
  const staffMain: NavLink[] = [
    ...(getStartedShows(user) ? [getStartedLink] : []),
    ...teacherLinks.slice(0, 4),
    ...meetingLinks,
    ...teacherLinks.slice(4),
  ];
  // The Media Library's entry: the server's answer for this very account.
  const canMedia = isStaff && allowed('/media-library');
  const mediaOn = useMediaLibraryStore((s) => s.owner === mediaOwner(user) && s.status !== null);
  const schoolHasMedia = useMediaLibraryStore((s) => s.owner === mediaOwner(user) && s.on);
  const loadMedia = useMediaLibraryStore((s) => s.load);
  const mainLinks = user?.role === 'PARENT' ? parentMain : staffMain.filter((l) => allowed(l.href) && (l.href !== '/media-library' || mediaOn));
  // School Schedule sits in the Admin Panel dropdown when there is one; otherwise it is a top-level link.
  const isAdminPanelPath =
    (pathname.startsWith('/admin-panel') && !isRegistrationPath && !isShopPath) || (showAdminPanel && isSchoolSchedulePath);

  const [attendanceOpen, toggleAttendance] = useMenuSection('attendance', isAttendancePath);
  const [registrationOpen, toggleRegistration] = useMenuSection('forms', isRegistrationPath);
  const [shopOpen, toggleShop] = useMenuSection('shop', isShopPath);
  const [adminPanelOpen, toggleAdminPanel] = useMenuSection('admin', isAdminPanelPath);
  const [financeOpen, toggleFinance] = useMenuSection('finance', isFinancePath);

  useEffect(() => {
    if (user?.id && user.role !== 'STUDENT') void loadMeetings();
  }, [user?.id, user?.role, loadMeetings]);

  useEffect(() => {
    if (user?.id && canMeetingsOffice) void loadOfficeMeetings();
  }, [user?.id, canMeetingsOffice, loadOfficeMeetings]);

  // Families only: whether the school shares its staff directory with them (read once per school).
  useEffect(() => {
    if (user?.role === 'PARENT' && user.school) void loadStaffDirectory(user.school);
  }, [user?.role, user?.school, loadStaffDirectory]);

  // Families only: whether the school's shop has anything for them (at most once a minute).
  useEffect(() => {
    if (user?.role === 'PARENT' && user.id) void loadParentShop();
  }, [user?.role, user?.id, user?.school, loadParentShop]);
  useEffect(() => {
    if (user?.role === 'PARENT' && user.id) void loadParentAlbums();
  }, [user?.role, user?.id, user?.school, yearId, loadParentAlbums, pathname]);

  useEffect(() => {
    if (user?.id && canMedia) void loadMedia();
  }, [user?.id, user?.role, user?.school, canMedia, loadMedia, pathname]);
  // The Media Library link comes soon after something is first shared with them and goes when nothing is, without signing in again.
  useEffect(() => {
    if (!canMedia || !schoolHasMedia) return;
    const ask = () => { if (document.visibilityState === 'visible') void loadMedia(); };
    const timer = setInterval(ask, MEDIA_ASK_MS);
    window.addEventListener('focus', ask);
    return () => { clearInterval(timer); window.removeEventListener('focus', ask); };
  }, [canMedia, schoolHasMedia, loadMedia]);

  // Close sidebar on route change (mobile)
  useEffect(() => {
    closeSidebar();
  }, [pathname, closeSidebar]);

  // The forms' new-submission dot, for whoever can open the forms
  useEffect(() => {
    if (canForms) {
      getNewSubmissionCount()
        .then((res) => setNewSubmissionCount(res.data.count))
        .catch(() => {});
    }
  }, [canForms, setNewSubmissionCount]);

  // The shop's new-order count, for whoever can open the shop (at most once a minute).
  useEffect(() => {
    if (canShop) void loadShopOrders();
  }, [canShop, loadShopOrders]);

  // The hand-out count, for someone with only Hand out (at most once a minute).
  useEffect(() => {
    if (handOutOnly) void loadHandout();
  }, [handOutOnly, loadHandout]);

  // Close sidebar when clicking outside (mobile)
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const sidebar = document.getElementById('mobile-sidebar');
      // A guided tour opened it to point at a link, or one of its own rows opened a panel over it: neither is outside.
      if ((event.target as Element | null)?.closest?.('[data-tour-layer], [data-sidebar-popover]')) return;
      if (sidebarOpen && sidebar && !sidebar.contains(event.target as Node)) {
        closeSidebar();
      }
    };

    if (sidebarOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [sidebarOpen, closeSidebar]);

  if (!user) return null

  const isParent = user.role === 'PARENT';
  const isAt = (href: string) => pathname === href || pathname.startsWith(href + '/');

  return (
    <>
    {/* On a phone the page dims behind the drawer; a press on it closes it (the outside press above). */}
    {sidebarOpen && <div aria-hidden="true" className="fixed inset-0 z-[56] bg-slate-900/30 lg:hidden" />}
    <aside
      id="mobile-sidebar"
      data-shell-sidebar="lg"
      className={`
        fixed inset-y-0 left-0 z-[56] flex w-[min(19rem,86vw)] flex-col border-r border-line side
        transition-[translate,visibility] duration-300 ease-out lg:w-sidebar print:hidden
        ${sidebarOpen ? 'translate-x-0' : 'max-lg:invisible -translate-x-full'}
        lg:translate-x-0
      `}
    >
      {/* SchoolMule, then the school, the year and the view on a card that rests over the band's edge. */}
      <div className="side-head">
        <SchoolMuleHome href={roleHome(user.role)} onClick={closeSidebar} />
        <SchoolMenu />
        <button
          type="button"
          onClick={closeSidebar}
          aria-label="Close menu"
          className="absolute right-2 top-2 grid h-11 w-11 cursor-pointer place-items-center rounded-lg text-slate-600 transition-colors hover:bg-white/60 lg:hidden"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
      </div>

      <MenuList>
        {isParent && <ChildSwitcher />}

        {mainLinks.map(link => (
          <NavItem
            key={link.href}
            href={link.href}
            label={link.label}
            icon={link.icon}
            isActive={
              isParent || link.href === '/classes'
                ? isAt(link.href)
                : pathname === link.href || (link.label === 'Meetings' && pathname.startsWith('/admin-panel/parent-teacher-meetings'))
            }
            badge={link.href === '/messages' || link.href === '/parent/messages' ? inboxCount : link.href === '/my-meetings' ? myMeetingCount : undefined}
            badgeTitle={link.href === '/messages' || link.href === '/parent/messages' ? inboxLabel : link.href === '/my-meetings' ? 'Meetings ahead' : undefined}
            amber={isParent}
            pill={link.href === '/parent/classes' && !parentClassesSeen ? 'New'
              : link.href === '/parent/meetings' && meetingsOpen ? 'Open'
                : link.href === officeHref && link.label === 'Meetings' && officeOpen ? 'Open' : undefined}
          />
        ))}

        {!isParent && (
          <>
            {hasToolsBlock && <NavRule />}

            {(canGeneralAttendance || canClassAttendance) && (
              <NavSection
                label="Attendance"
                path="/attendance"
                icon={ClipboardDocumentCheckIcon}
                isOpen={attendanceOpen}
                onToggle={toggleAttendance}
                isActive={isAttendancePath}
              >
                {canGeneralAttendance && <SubNavItem href="/attendance/general" label="General Attendance" isActive={isAt('/attendance/general')} />}
                {canClassAttendance && <SubNavItem href="/attendance/class" label="Class Attendance" isActive={isAt('/attendance/class')} />}
                {canGeneralAttendance && <SubNavItem href="/attendance/arrivals" label="Arrivals and pickups" isActive={isAt('/attendance/arrivals')} />}
                {canGeneralAttendance && <SubNavItem href="/attendance/absences" label="Absences" isActive={isAt('/attendance/absences')} />}
              </NavSection>
            )}

            {canReports && <NavItem href="/reports" label="Reports" icon={ChartBarIcon} isActive={pathname.startsWith('/reports')} />}

            {canStudentNotes && <NavItem href="/student-notes" label="Notes and incidents" icon={PencilSquareIcon} isActive={pathname.startsWith('/student-notes')} />}

            {/* Student Views — custom filtered lists for awards/recognition */}
            {canStudentViews && <NavItem href="/student-views" label="Student Views" icon={TrophyIcon} isActive={pathname.startsWith('/student-views')} />}

            {/* Report Cards: generate, view, email and download on one page */}
            {canReportCards && <NavItem href="/report-cards" label="Report Cards" icon={DocumentChartBarIcon} isActive={isReportCardPath} />}

            <NavRule />

            {/* Their own day, or the whole school's for an admin who doesn't teach */}
            <ScheduleMenu />

            {/* School Schedule — the published timetable. Top-level unless the Admin Panel section carries it. */}
            {!showAdminPanel && <NavItem href="/school-schedule" label="School Schedule" icon={CalendarDaysIcon} isActive={isSchoolSchedulePath} />}

            {/* Attendance log: staff_attendance holders manage everyone's, other staff see their own */}
            {allowed('/staff-attendance') ? (
              <NavItem href="/staff-attendance" label="Staff Attendance" icon={IdentificationIcon} isActive={pathname === '/staff-attendance'} />
            ) : (
              <NavItem href="/my-attendance" label="My Attendance" icon={UserCircleIcon} isActive={pathname === '/my-attendance'} />
            )}

            {/* Forms, Shop and Finance stay on the side; everything else lives in the Admin Panel section */}
            {canForms && (
              <NavSection
                label="Forms"
                path="/admin-panel/forms"
                icon={ClipboardDocumentListIcon}
                isOpen={registrationOpen}
                onToggle={toggleRegistration}
                isActive={isRegistrationPath}
              >
                <SubNavItem href="/admin-panel/forms" label="Form Builder" isActive={pathname === '/admin-panel/forms'} />
                <SubNavItem href="/admin-panel/forms/submissions" label="Submissions" isActive={isAt('/admin-panel/forms/submissions')} dot={newSubmissionCount > 0 ? 'New submissions' : undefined} />
              </NavSection>
            )}

            {canShop && (
              <NavSection
                label="Shop"
                path="/admin-panel/shop"
                icon={ShoppingBagIcon}
                isOpen={shopOpen}
                onToggle={toggleShop}
                isActive={isShopPath}
                badge={newShopOrders}
                badgeTitle={newShopOrders === 1 ? 'new order' : 'new orders'}
              >
                <SubNavItem href="/admin-panel/shop/orders" label="Orders" isActive={isAt('/admin-panel/shop/orders')} />
                <SubNavItem href="/admin-panel/shop/products" label="Products" isActive={isAt('/admin-panel/shop/products')} />
                <SubNavItem href="/admin-panel/shop/stock" label="Stock" isActive={isAt('/admin-panel/shop/stock')} />
                <SubNavItem href="/admin-panel/shop/discounts" label="Discount codes" isActive={isAt('/admin-panel/shop/discounts')} />
                <SubNavItem href="/admin-panel/shop/settings" label="Settings" isActive={isAt('/admin-panel/shop/settings')} />
              </NavSection>
            )}

            {handOutOnly && (
              <NavSection
                label="Shop"
                path="/admin-panel/shop"
                icon={ShoppingBagIcon}
                isOpen={shopOpen}
                onToggle={toggleShop}
                isActive={isShopPath}
                badge={handoutWaiting}
                badgeTitle={handoutWaiting === 1 ? 'order waiting to be handed out' : 'orders waiting to be handed out'}
              >
                <SubNavItem href={HANDOUT_PATH} label="Hand out" isActive={isAt(HANDOUT_PATH)} />
              </NavSection>
            )}

            {canFinance && (
              <NavSection
                label="Finance"
                path="/finance"
                icon={BanknotesIcon}
                isOpen={financeOpen}
                onToggle={toggleFinance}
                isActive={isFinancePath}
              >
                <SubNavItem href="/finance/tuition" label="Tuition" isActive={isAt('/finance/tuition') && !isAt('/finance/tuition/statements')} />
                <SubNavItem href="/finance/tuition/statements" label="Statements" isActive={isAt('/finance/tuition/statements')} />
                <SubNavItem href="/finance/payments" label="Payments" isActive={isAt('/finance/payments')} />
              </NavSection>
            )}

            {showAdminPanel && (
              <NavSection
                label="Admin Panel"
                path="/admin-panel"
                icon={ShieldCheckIcon}
                isOpen={adminPanelOpen}
                onToggle={toggleAdminPanel}
                isActive={isAdminPanelPath}
              >
                {/* Overview stays pinned first */}
                {adminPanel.overview && <SubNavItem href={ADMIN_PANEL_OVERVIEW} label="Overview" isActive={pathname === ADMIN_PANEL_OVERVIEW} />}
                {adminPanel.groups.map((group) => (
                  <SubNavGroup key={group.label} label={group.label}>
                    {group.items.map((item) => (
                      <SubNavItem key={item.href} href={item.href} label={item.label} isActive={item.exact ? pathname === item.href : isAt(item.href)} />
                    ))}
                  </SubNavGroup>
                ))}
              </NavSection>
            )}
          </>
        )}

        <NavRule />

        {/* What's New (not shown to parents) */}
        {!isParent && <NavItem href="/whats-new" icon={SparklesIcon} label="What's New" isActive={pathname === '/whats-new'} dot={hasUnread} />}
        <NavItem href="/support" icon={QuestionMarkCircleIcon} label="Help" isActive={pathname === '/support'} />
        <NavItem href="/settings" label="Settings" icon={Cog6ToothIcon} isActive={pathname === '/settings'} />
      </MenuList>

      {/* SchoolMule, then the person: settings, the SchoolMule website and signing out. For staff who are also parents, the switch sits above it. */}
      <div className="space-y-2 border-t border-(--side-line) px-3 py-(--nav-gap)">
        <ViewSwitchRow />
        <AccountMenu />
      </div>
    </aside>
    </>
  )
}

export default Sidebar;

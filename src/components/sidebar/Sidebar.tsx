'use client'
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import LogoutModal from '../logout/logoutModal';
import Avatar from '@/components/avatar/Avatar';
import {
  Cog6ToothIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  XMarkIcon,
  HomeIcon,
  UserGroupIcon,
  AcademicCapIcon,
  BookOpenIcon,
  ClipboardDocumentCheckIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  QuestionMarkCircleIcon,
  EnvelopeIcon,
  ShieldCheckIcon,
  DocumentChartBarIcon,
  PencilSquareIcon,
  EyeIcon,
  PresentationChartLineIcon,
  UserCircleIcon,
  IdentificationIcon,
  SparklesIcon,
  TrophyIcon,
  CalendarDaysIcon,
  Squares2X2Icon,
  ChatBubbleLeftRightIcon,
  ClockIcon,
  InboxIcon,
  BanknotesIcon,
  CreditCardIcon,
  CurrencyDollarIcon,
  GlobeAltIcon,
  ArrowTopRightOnSquareIcon,
  ShoppingBagIcon,
  TagIcon,
  ArchiveBoxIcon,
  AdjustmentsHorizontalIcon,
  GiftIcon,
  InboxStackIcon,
  PhotoIcon,
  ReceiptPercentIcon
} from '@heroicons/react/24/outline';
import { useState, useEffect, Fragment } from 'react';
import { useUserStore } from '@/store/useUserStore'
import { MEDIA_ASK_MS, mediaOwner, useMediaLibraryStore } from '@/store/useMediaLibraryStore';
import { useStaffDirectoryStore } from '@/store/useStaffDirectoryStore';
import { navTourTarget } from '@/components/tours/navTargets';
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
import SchoolYearSelector from '@/components/navbar/SchoolYearSelector'
import ChildSwitcher from '@/components/parent/ChildSwitcher'
import ViewSwitcher from '@/components/navbar/ViewSwitcher'
import { canSwitchViews, viewLabelFor } from '@/lib/viewSwitch'
import { roleLabel } from '@/components/adminUsers/userDisplay'
import { useRememberedHref } from '@/hooks/useFilterParams'
import { useParentClassesSeen } from '@/lib/parentClassesSeen'
import { accessInfo, canOpenPath } from '@/lib/permissions'
import { ADMIN_PANEL_OVERVIEW, adminPanelNavFor } from '@/lib/adminPanelNav'
import { VIEW_WEBSITE_HREF } from '@/lib/websiteVisit'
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

const supportLinks: NavLink[] = [
  { href: '/support', label: 'Help & Support', icon: QuestionMarkCircleIcon },
  { href: '/contact-us', label: 'Contact', icon: EnvelopeIcon }
];

const Sidebar = () => {
  const pathname = usePathname();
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
  const canReportCards = allowed('/report-cards');
  const hasToolsBlock = canGeneralAttendance || canClassAttendance || canReports || canStudentViews || canReportCards;
  const adminPanel = adminPanelNavFor(user);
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
  const staffMain: NavLink[] = meetingLinks.length
    ? [...teacherLinks.slice(0, 4), ...meetingLinks, ...teacherLinks.slice(4)]
    : teacherLinks;
  // The Media Library's entry: the server's answer for this very account.
  const canMedia = isStaff && allowed('/media-library');
  const mediaOn = useMediaLibraryStore((s) => s.owner === mediaOwner(user) && s.status !== null);
  const schoolHasMedia = useMediaLibraryStore((s) => s.owner === mediaOwner(user) && s.on);
  const loadMedia = useMediaLibraryStore((s) => s.load);
  const mainLinks = user?.role === 'PARENT' ? parentMain : staffMain.filter((l) => allowed(l.href) && (l.href !== '/media-library' || mediaOn));
  // School Schedule sits in the Admin Panel dropdown when there is one; otherwise it is a top-level link.
  const isAdminPanelPath =
    (pathname.startsWith('/admin-panel') && !isRegistrationPath && !isShopPath) || (showAdminPanel && isSchoolSchedulePath);

  const [attendanceOpen, setAttendanceOpen] = useState(isAttendancePath);
  const [registrationOpen, setRegistrationOpen] = useState(isRegistrationPath);
  const [shopOpen, setShopOpen] = useState(isShopPath);
  const [adminPanelOpen, setAdminPanelOpen] = useState(isAdminPanelPath);
  const [financeOpen, setFinanceOpen] = useState(isFinancePath);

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
      // A guided tour opened it to point at a link: its own buttons don't count as outside.
      if ((event.target as Element | null)?.closest?.('[data-tour-layer]')) return;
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

  // A custom access role names what the account does better than its base role.
  const staffLabel = (isStaff && user.accessRole?.name) || roleLabel(user.role ?? '')

  // Nav hrefs re-expand each page's remembered filters (filter memory), so
  // returning to Students via the sidebar shows the grade the user had picked.
  const NavItem = ({ href, label, icon: Icon, isActive, badge, badgeTitle, pill }: { href: string; label: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; isActive: boolean; badge?: number; badgeTitle?: string; pill?: string }) => (
    <Link
      href={useRememberedHref(href)}
      data-tour={navTourTarget(href)}
      className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 group ${
        isActive
          ? 'bg-gradient-to-r from-cyan-50 to-teal-50 text-cyan-700 font-medium border border-cyan-100'
          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      }`}
    >
      <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-cyan-600' : 'text-slate-400 group-hover:text-slate-600'}`} />
      <span className="text-sm flex-1">{label}</span>
      {pill && (
        <span className="rounded-full bg-amber-700 px-[7px] py-0.5 text-[10px] font-semibold text-white">{pill}</span>
      )}
      {badge !== undefined && badge > 0 && (
        <span title={badgeTitle} className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-semibold text-white ${user?.role === 'PARENT' ? 'bg-amber-700' : 'bg-cyan-600'}`}>
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </Link>
  );

  const DropdownSection = ({
    label,
    icon: Icon,
    isOpen,
    onToggle,
    children,
    isActive,
    badge,
    badgeTitle
  }: {
    label: string;
    icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
    isOpen: boolean;
    onToggle: () => void;
    children: React.ReactNode;
    isActive: boolean;
    badge?: number | null;
    badgeTitle?: string;
  }) => (
    <div>
      <button
        onClick={onToggle}
        className={`flex items-center justify-between w-full px-4 py-2.5 rounded-xl transition-all duration-200 cursor-pointer ${
          isActive
            ? 'bg-gradient-to-r from-cyan-50 to-teal-50 text-cyan-700 font-medium border border-cyan-100'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <div className="flex items-center gap-3">
          <Icon className={`w-5 h-5 ${isActive ? 'text-cyan-600' : 'text-slate-400'}`} />
          <span className="text-sm">{label}</span>
        </div>
        <span className="flex items-center gap-2">
          {badge != null && badge > 0 && (
            <span title={badgeTitle} className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-cyan-600 px-1.5 text-[10px] font-semibold text-white">
              {badge > 99 ? '99+' : badge}
              {badgeTitle && <span className="sr-only"> {badgeTitle}</span>}
            </span>
          )}
          {isOpen ? (
            <ChevronDownIcon className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronRightIcon className="w-4 h-4 text-slate-400" />
          )}
        </span>
      </button>
      <div className={`overflow-hidden transition-all duration-200 ${isOpen ? 'max-h-[64rem] opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="ml-4 mt-1 pl-4 border-l-2 border-slate-100 space-y-1">
          {children}
        </div>
      </div>
    </div>
  );

  // Small label that splits a long dropdown into scannable groups
  const SubNavGroup = ({ label }: { label: string }) => (
    <p className="px-3 pt-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-slate-400 select-none">
      {label}
    </p>
  );

  const SubNavItem = ({ href, label, icon: Icon, exact }: { href: string; label: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; exact?: boolean }) => {
    const isActive = exact ? pathname === href : (pathname === href || pathname.startsWith(href + '/'));
    const rememberedHref = useRememberedHref(href)
    return (
      <Link
        href={rememberedHref}
        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-all duration-200 ${
          isActive
            ? 'bg-cyan-50 text-cyan-700 font-medium'
            : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
        }`}
      >
        <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-600' : 'text-slate-400'}`} />
        {label}
      </Link>
    );
  };

  return (
    <aside
      id="mobile-sidebar"
      className={`
        w-72 fixed top-0 bottom-0 left-0 bg-white border-r border-slate-200 z-[56]
        flex flex-col
        transform transition-transform duration-300 ease-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:translate-x-0
      `}
    >
      {/* Header */}
      <div className="h-20 flex items-center justify-center px-6 relative">
        <Link href={user?.role === 'PARENT' ? '/parent/dashboard' : '/dashboard'} className="group">
          <Image
            src="/logo/trimmedlogo.png"
            alt="SchoolMule"
            width={140}
            height={44}
            className="h-18 w-auto transition-transform duration-200 group-hover:scale-105 pr-4"
          />
        </Link>
        <button
          onClick={closeSidebar}
          className="lg:hidden absolute right-4 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-4 py-6 space-y-1.5">
        {/* School Year Selector (Mobile) */}
        <div className="lg:hidden px-0 pb-2">
          <SchoolYearSelector />
        </div>

        {/* Child Switcher (Parents) */}
        {user?.role === 'PARENT' && <ChildSwitcher />}

        {/* Main Links */}
        {mainLinks.map(link => (
          <NavItem
            key={link.href}
            href={link.href}
            label={link.label}
            icon={link.icon}
            isActive={
              user?.role === 'PARENT' || link.href === '/classes'
                ? pathname === link.href || pathname.startsWith(link.href + '/')
                : pathname === link.href || (link.label === 'Meetings' && pathname.startsWith('/admin-panel/parent-teacher-meetings'))
            }
            badge={link.href === '/messages' || link.href === '/parent/messages' ? inboxCount : link.href === '/my-meetings' ? myMeetingCount : undefined}
            badgeTitle={link.href === '/messages' || link.href === '/parent/messages' ? inboxLabel : link.href === '/my-meetings' ? 'Meetings ahead' : undefined}
            pill={link.href === '/parent/classes' && !parentClassesSeen ? 'New'
              : link.href === '/parent/meetings' && meetingsOpen ? 'Open'
                : link.href === officeHref && link.label === 'Meetings' && officeOpen ? 'Open' : undefined}
          />
        ))}

        {user?.role !== 'PARENT' && (
          <>
            {hasToolsBlock && (
              <div className="py-3">
                <div className="border-t border-slate-100" />
              </div>
            )}

            {/* Attendance Dropdown */}
            {(canGeneralAttendance || canClassAttendance) && (
              <DropdownSection
                label="Attendance"
                icon={ClipboardDocumentCheckIcon}
                isOpen={attendanceOpen}
                onToggle={() => setAttendanceOpen(!attendanceOpen)}
                isActive={isAttendancePath}
              >
                {canGeneralAttendance && (
                  <SubNavItem href="/attendance/general" label="General Attendance" icon={ClipboardDocumentListIcon} />
                )}
                {canClassAttendance && (
                  <SubNavItem href="/attendance/class" label="Class Attendance" icon={AcademicCapIcon} />
                )}
                {canGeneralAttendance && <SubNavItem href="/attendance/absences" label="Absences" icon={CalendarDaysIcon} />}
              </DropdownSection>
            )}

            {/* Reports */}
            {canReports && (
              <NavItem
                href="/reports"
                label="Reports"
                icon={ChartBarIcon}
                isActive={pathname.startsWith('/reports')}
              />
            )}

            {/* Student Views — custom filtered lists for awards/recognition */}
            {canStudentViews && (
              <NavItem
                href="/student-views"
                label="Student Views"
                icon={TrophyIcon}
                isActive={pathname.startsWith('/student-views')}
              />
            )}

            {/* Report Cards: generate, view, email and download on one page */}
            {canReportCards && (
              <NavItem href="/report-cards" label="Report Cards" icon={DocumentChartBarIcon} isActive={isReportCardPath} />
            )}

            {/* Divider */}
            <div className="py-3">
              <div className="border-t border-slate-100" />
            </div>

            {/* Attendance log: staff_attendance holders manage everyone's, other staff see their own */}
            {allowed('/staff-attendance') ? (
              <NavItem
                href="/staff-attendance"
                label="Staff Attendance"
                icon={IdentificationIcon}
                isActive={pathname === '/staff-attendance'}
              />
            ) : (
              <NavItem
                href="/my-attendance"
                label="My Attendance"
                icon={UserCircleIcon}
                isActive={pathname === '/my-attendance'}
              />
            )}

            {/* School Schedule — the published timetable. Top-level unless the Admin Panel dropdown carries it. */}
            {!showAdminPanel && (
              <NavItem
                href="/school-schedule"
                label="School Schedule"
                icon={CalendarDaysIcon}
                isActive={isSchoolSchedulePath}
              />
            )}

            {/* Forms, Shop and Finance stay on the side; everything else lives in the Admin Panel dropdown */}
            {canForms && (
              <DropdownSection
                label="Forms"
                icon={ClipboardDocumentListIcon}
                isOpen={registrationOpen}
                onToggle={() => setRegistrationOpen(!registrationOpen)}
                isActive={isRegistrationPath}
              >
                <SubNavItem href="/admin-panel/forms" label="Form Builder" icon={PencilSquareIcon} exact />
                <div className="relative">
                  <SubNavItem href="/admin-panel/forms/submissions" label="Submissions" icon={EyeIcon} />
                  {newSubmissionCount > 0 && (
                    <span className="absolute top-1/2 -translate-y-1/2 right-2 h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
                  )}
                </div>
              </DropdownSection>
            )}

            {canShop && (
              <DropdownSection
                label="Shop"
                icon={ShoppingBagIcon}
                isOpen={shopOpen}
                onToggle={() => setShopOpen(!shopOpen)}
                isActive={isShopPath}
                badge={newShopOrders}
                badgeTitle={newShopOrders === 1 ? 'new order' : 'new orders'}
              >
                <SubNavItem href="/admin-panel/shop/orders" label="Orders" icon={InboxStackIcon} />
                <SubNavItem href="/admin-panel/shop/products" label="Products" icon={TagIcon} />
                <SubNavItem href="/admin-panel/shop/stock" label="Stock" icon={ArchiveBoxIcon} />
                <SubNavItem href="/admin-panel/shop/discounts" label="Discount codes" icon={ReceiptPercentIcon} />
                <SubNavItem href="/admin-panel/shop/settings" label="Settings" icon={AdjustmentsHorizontalIcon} />
              </DropdownSection>
            )}

            {handOutOnly && (
              <DropdownSection
                label="Shop"
                icon={ShoppingBagIcon}
                isOpen={shopOpen}
                onToggle={() => setShopOpen(!shopOpen)}
                isActive={isShopPath}
                badge={handoutWaiting}
                badgeTitle={handoutWaiting === 1 ? 'order waiting to be handed out' : 'orders waiting to be handed out'}
              >
                <SubNavItem href={HANDOUT_PATH} label="Hand out" icon={GiftIcon} />
              </DropdownSection>
            )}

            {canFinance && (
              <DropdownSection
                label="Finance"
                icon={BanknotesIcon}
                isOpen={financeOpen}
                onToggle={() => setFinanceOpen(!financeOpen)}
                isActive={isFinancePath}
              >
                <SubNavItem href="/finance/tuition" label="Tuition" icon={CurrencyDollarIcon} />
                <SubNavItem href="/finance/payments" label="Payments" icon={CreditCardIcon} />
              </DropdownSection>
            )}

            {showAdminPanel && (
              <DropdownSection
                label="Admin Panel"
                icon={ShieldCheckIcon}
                isOpen={adminPanelOpen}
                onToggle={() => setAdminPanelOpen(!adminPanelOpen)}
                isActive={isAdminPanelPath}
              >
                {/* Overview stays pinned first */}
                {adminPanel.overview && (
                  <SubNavItem href={ADMIN_PANEL_OVERVIEW} label="Overview" icon={Squares2X2Icon} exact />
                )}
                {adminPanel.groups.map((group) => (
                  <Fragment key={group.label}>
                    <SubNavGroup label={group.label} />
                    {group.items.map((item) => (
                      <SubNavItem key={item.href} href={item.href} label={item.label} icon={item.icon} exact={item.exact} />
                    ))}
                  </Fragment>
                ))}
              </DropdownSection>
            )}
          </>
        )}

        {/* Divider */}
        <div className="py-1">
          <div className="border-t border-slate-100" />
        </div>

        {/* What's New (not shown to parents) */}
        {user?.role !== 'PARENT' && (
          <div className="relative">
            <NavItem
              href="/whats-new"
              icon={SparklesIcon}
              label="What's New"
              isActive={pathname === '/whats-new'}
            />
            {hasUnread && (
              <span className="absolute top-1/2 -translate-y-1/2 right-4 h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
            )}
          </div>
        )}

        {/* Settings */}
        <NavItem
          href="/settings"
          label="Settings"
          icon={Cog6ToothIcon}
          isActive={pathname === '/settings'}
        />

        {/* The marketing website, in its own tab: opening it there lets a
            signed-in user browse it, while this tab stays in the app. */}
        <a
          href={VIEW_WEBSITE_HREF}
          target="_blank"
          rel="noopener"
          className="flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 group text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        >
          <GlobeAltIcon className="w-5 h-5 flex-shrink-0 text-slate-400 group-hover:text-slate-600" />
          <span className="text-sm flex-1">SchoolMule website</span>
          <ArrowTopRightOnSquareIcon className="w-4 h-4 flex-shrink-0 text-slate-300 group-hover:text-slate-500" />
        </a>

        {/* Support Links (Mobile) */}
        <div className="lg:hidden space-y-1.5">
          {supportLinks.map(link => (
            <NavItem
              key={link.href}
              href={link.href}
              label={link.label}
              icon={link.icon}
              isActive={pathname === link.href}
            />
          ))}
        </div>

        {/* Logout */}
        <div className="pt-2">
          <LogoutModal />
        </div>
      </nav>

      {/* User Info Footer. The card opens Settings (photo, avatar, password).
          For staff who are also parents it names the active view and carries
          the switch; this is the only placement on phones. */}
      <div className="p-4 border-t border-slate-100 bg-slate-50 space-y-3">
        <Link
          href="/settings"
          title="Profile and settings"
          aria-current={pathname === '/settings' ? 'page' : undefined}
          className="-m-2 flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
        >
          <Avatar
            name={user.fullName || user.username || 'You'}
            avatar={user.avatar}
            photoUrl={user.photoUrl}
            size={40}
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{user.username}</p>
            <p className="text-xs text-slate-500 truncate">
              {canSwitchViews(user)
                ? user.role === 'PARENT'
                  ? `${viewLabelFor(user.role)} · ${user.accessRole?.name ?? roleLabel(user.baseRole ?? '')} account`
                  : `${staffLabel} · also a parent`
                : staffLabel}
            </p>
          </div>
        </Link>
        <ViewSwitcher variant="card" />
      </div>
    </aside>
  )
}

export default Sidebar;

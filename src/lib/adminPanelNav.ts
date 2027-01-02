// src/lib/adminPanelNav.ts
// The sidebar's Admin Panel dropdown: its groups, and what of it a user gets
// (adminPanelNav.test.ts). Every item is filtered by the route rules
// (lib/permissions), so a link can never lead to a page the router bounces;
// a group with nothing left loses its heading, and the dropdown exists only
// when at least one gated tool in it opens for the user. Overview is pinned
// first by the sidebar whenever the user can open it.

import type React from 'react'
import {
  AcademicCapIcon,
  AdjustmentsHorizontalIcon,
  ArrowUpTrayIcon,
  BellAlertIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  ClockIcon,
  CreditCardIcon,
  ChatBubbleOvalLeftEllipsisIcon,
  CogIcon,
  DocumentTextIcon,
  IdentificationIcon,
  KeyIcon,
  LockClosedIcon,
  PhotoIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TableCellsIcon,
  TagIcon,
  TrophyIcon,
  UserGroupIcon,
  UsersIcon,
} from '@heroicons/react/24/outline'
import { canOpenPath, type AccessUser } from '@/lib/permissions'

/** Tools the server can have switched off, or that not every school has. Not known yet counts as off. */
export type PanelFeatures = { listImport?: boolean; billing?: boolean; highSchool?: boolean }

export type PanelLink = {
  href: string
  label: string
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
  exact?: boolean
  /** Open to all staff: listed in the dropdown when it exists, never the reason it exists. */
  everyone?: boolean
  /** Listed only where the server has this on. */
  feature?: keyof PanelFeatures
}

export type PanelGroup = { label: string; items: PanelLink[] }

export const ADMIN_PANEL_OVERVIEW = '/admin-panel'

export const ADMIN_PANEL_GROUPS: readonly PanelGroup[] = [
  {
    label: 'People',
    items: [
      { href: '/admin-panel/users', label: 'Users', icon: UsersIcon },
      { href: '/admin-panel/staff-directory', label: 'Staff Directory', icon: IdentificationIcon },
      { href: '/admin-panel/roles', label: 'Roles', icon: LockClosedIcon },
      { href: '/admin-panel/student-accounts', label: 'Student accounts', icon: KeyIcon },
      { href: '/admin-panel/sign-up-page', label: 'Sign-up page', icon: QrCodeIcon },
      { href: '/admin-panel/approvals', label: 'User Approvals', icon: ShieldCheckIcon },
      { href: '/admin-panel/relations', label: 'Parent Relations', icon: UserGroupIcon },
      { href: '/admin-panel/messages', label: 'All Messages', icon: ChatBubbleOvalLeftEllipsisIcon },
    ],
  },
  {
    label: 'School setup',
    items: [
      { href: '/admin-panel/school-settings', label: 'School Settings', icon: CogIcon },
      { href: '/admin-panel/billing', label: 'Plan and billing', icon: CreditCardIcon, feature: 'billing' },
      { href: '/admin-panel/import', label: 'Bring in your lists', icon: ArrowUpTrayIcon, feature: 'listImport' },
      { href: '/admin-panel/school-calendar', label: 'School Calendar', icon: CalendarDaysIcon },
      { href: '/admin-panel/attendance-reasons', label: 'Attendance Settings', icon: TagIcon },
      { href: '/admin-panel/bells', label: 'School Bells', icon: BellAlertIcon },
      { href: '/admin-panel/school-assets', label: 'School Assets', icon: PhotoIcon },
      { href: '/admin-panel/grading', label: 'Grading', icon: AdjustmentsHorizontalIcon },
      { href: '/admin-panel/report-templates', label: 'Report Templates', icon: DocumentTextIcon },
      { href: '/admin-panel/certificate-templates', label: 'Certificate Templates', icon: TrophyIcon },
      { href: '/admin-panel/activity', label: 'Activity log', icon: ClipboardDocumentListIcon },
      { href: '/admin-panel/muley', label: 'Muley activity', icon: SparklesIcon },
    ],
  },
  {
    // Only where the school switched on Grades 9 to 12.
    label: 'High school',
    items: [
      { href: '/admin-panel/courses', label: 'Courses', icon: AcademicCapIcon, feature: 'highSchool' },
      { href: '/admin-panel/course-marks', label: 'Course marks', icon: ClipboardDocumentCheckIcon, feature: 'highSchool' },
    ],
  },
  {
    label: 'Planning',
    items: [
      { href: '/admin-panel/schedule-planner', label: 'Schedule Planner', icon: TableCellsIcon },
      { href: '/school-schedule', label: 'School Schedule', icon: CalendarDaysIcon, exact: true, everyone: true },
      { href: '/admin-panel/agendas', label: 'Agenda Editor', icon: BookOpenIcon },
      { href: '/admin-panel/parent-teacher-meetings', label: 'Parent–Teacher Meetings', icon: ClockIcon },
    ],
  },
]

export type AdminPanelNav = {
  /** Whether the dropdown exists at all. */
  show: boolean
  /** Overview, pinned first. */
  overview: boolean
  groups: PanelGroup[]
}

export const adminPanelNavFor = (user: AccessUser | null | undefined, features: PanelFeatures = {}): AdminPanelNav => {
  const on = (i: PanelLink) => !i.feature || Boolean(features[i.feature])
  const groups = ADMIN_PANEL_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => on(i) && canOpenPath(i.href, user)) })).filter(
    (g) => g.items.length > 0,
  )
  return {
    show: groups.some((g) => g.items.some((i) => !i.everyone)),
    overview: canOpenPath(ADMIN_PANEL_OVERVIEW, user),
    groups,
  }
}

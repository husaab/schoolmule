'use client'
// The person at the bottom of the sidebar. Pressing their name opens what is
// theirs: settings, the SchoolMule website, and signing out.

import Link from 'next/link'
import {
  ArrowRightStartOnRectangleIcon,
  ArrowTopRightOnSquareIcon,
  BellIcon,
  ChartBarSquareIcon,
  ChevronUpDownIcon,
  Cog6ToothIcon,
  GlobeAltIcon,
} from '@heroicons/react/24/outline'
import Avatar from '@/components/avatar/Avatar'
import LogoutModal from '@/components/logout/logoutModal'
import { roleLabel } from '@/components/adminUsers/userDisplay'
import { accessInfo } from '@/lib/permissions'
import { canSwitchViews, viewLabelFor } from '@/lib/viewSwitch'
import { VIEW_WEBSITE_HREF } from '@/lib/websiteVisit'
import { useUserStore } from '@/store/useUserStore'
import SidebarPopover from './SidebarPopover'

const ITEM = 'flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-slate-900 transition-colors hover:bg-fill focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent'
const ICON = 'h-[18px] w-[18px] shrink-0 text-slate-500'

export default function AccountMenu() {
  const user = useUserStore((s) => s.user)
  // A custom access role names what the account does better than its base role.
  const staffLabel = (accessInfo(user).staff && user.accessRole?.name) || roleLabel(user.role ?? '')
  const under = canSwitchViews(user)
    ? user.role === 'PARENT'
      ? `${viewLabelFor(user.role)} · ${user.accessRole?.name ?? roleLabel(user.baseRole ?? '')} account`
      : `${staffLabel} · also a parent`
    : staffLabel

  return (
    // The confirmation lives out here: the menu closes as it opens.
    <LogoutModal
      trigger={(askToSignOut) => (
        <SidebarPopover
          label="Your account"
          side="above"
          width={240}
          trigger={(props) => (
            <button {...props} className="flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-(--side-hover) focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--side-ring)">
              <Avatar name={user.fullName || user.username || 'You'} avatar={user.avatar} photoUrl={user.photoUrl} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium leading-5 text-(--side-strong)">{user.fullName || user.username}</span>
                <span className="block truncate text-[13px] leading-5 text-(--side-muted)">{under}</span>
              </span>
              <ChevronUpDownIcon className="h-4 w-4 shrink-0 text-(--side-muted)" aria-hidden="true" />
            </button>
          )}
        >
          {(close) => (
            <div className="p-1.5">
              <Link href="/settings" onClick={close} className={ITEM}><Cog6ToothIcon className={ICON} aria-hidden="true" />Settings</Link>
              {user.role === 'PARENT' && (
                <Link href="/parent/notifications" onClick={close} className={ITEM}><BellIcon className={ICON} aria-hidden="true" />Notifications</Link>
              )}
              {user.isPlatformOwner && (
                <Link href="/observe" onClick={close} className={ITEM}><ChartBarSquareIcon className={ICON} aria-hidden="true" />Observe</Link>
              )}
              {/* The marketing website, in its own tab: opening it there lets a
                  signed-in user browse it, while this tab stays in the app. */}
              <a href={VIEW_WEBSITE_HREF} target="_blank" rel="noopener" onClick={close} className={ITEM}>
                <GlobeAltIcon className={ICON} aria-hidden="true" />
                <span className="flex-1">SchoolMule website</span>
                <ArrowTopRightOnSquareIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </a>
              <div className="mx-2.5 my-1.5 border-t border-line" />
              <button type="button" onClick={() => { close(); askToSignOut() }} className={ITEM}>
                <ArrowRightStartOnRectangleIcon className={ICON} aria-hidden="true" />Sign out
              </button>
            </div>
          )}
        </SidebarPopover>
      )}
    />
  )
}

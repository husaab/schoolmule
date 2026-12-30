// src/components/studentPortal/StudentSidebar.tsx
// The student portal's desktop sidebar (md and up): the school, main nav, the
// "My classes" list, then SchoolMule's logo and the student's card with a Sign
// out menu. Below md the shell shows StudentBottomNav instead.
'use client'

import { navTourTarget } from '@/components/tours/navTargets'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRightStartOnRectangleIcon, EllipsisVerticalIcon, FaceSmileIcon } from '@heroicons/react/24/outline'
import SchoolLogo from '@/components/branding/SchoolLogo'
import SchoolMuleHome from '@/components/branding/SchoolMuleHome'
import LogoutModal from '@/components/logout/logoutModal'
import Avatar from '@/components/avatar/Avatar'
import AvatarPickerModal from '@/components/avatar/AvatarPickerModal'
import { saveAvatar } from '@/services/profileService'
import type { AvatarSpec } from '@/services/types/profile'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { userSchoolName } from '@/lib/schoolUtils'
import { gradeLabel } from '@/lib/studentAccounts'
import BackLink from '@/components/shared/BackLink'
import { STUDENT_NAV, isStudentNavActive } from './studentNav'
import { studentTone } from './studentTone'
import { useStudentBadges, useStudentClassLinks } from './useStudentBadges'
import { useStudentMe } from './useStudentMe'

export default function StudentSidebar() {
  const pathname = usePathname()
  const badges = useStudentBadges()
  const classes = useStudentClassLinks()
  const user = useUserStore((s) => s.user)

  return (
    <aside data-shell-sidebar="md" className="fixed inset-y-0 left-0 z-40 hidden w-sidebar flex-col border-r border-line bg-side md:flex">
      <div className="shrink-0 px-3 pb-1 pt-3">
        <Link href="/student" className="flex items-center gap-3 rounded-xl p-1.5 transition-colors hover:bg-slate-200/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
          <SchoolLogo mark schoolCode={user.school ?? null} logoUrl={user.schoolLogoUrl} name={user.schoolName} size={64} />
          <span className="line-clamp-2 min-w-0 flex-1 text-[15px] font-medium leading-5 text-slate-900">{userSchoolName(user) || 'SchoolMule'}</span>
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto">
        <nav aria-label="Main" className="flex flex-col gap-0.5 px-3 py-2">
          {STUDENT_NAV.map((item) => {
            const active = isStudentNavActive(item.href, pathname)
            const count = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0
            const Icon = item.icon
            return (
              <BackLink
                key={item.href}
                to={item.href}
                data-tour={navTourTarget(item.href)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-lg border px-3 text-[15px] transition-colors ${
                  active ? `${studentTone.navActive} font-medium` : 'border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-500'}`} aria-hidden="true" />
                <span className="flex-1">{item.label}</span>
                {count > 0 && (
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </BackLink>
            )
          })}
        </nav>

        {classes.length > 0 && (
          <div className="mx-3 flex flex-col gap-0.5 border-t border-line pb-6 pt-1">
            <span className="px-3 pb-1.5 pt-3 text-xs font-medium text-slate-500">
              My classes
            </span>
            {classes.map((c) => (
              <Link
                key={c.href}
                href={c.href}
                aria-current={pathname === c.href ? 'page' : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors ${
                  pathname === c.href ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- static class icon */}
                <img src={c.iconUrl} alt="" className="h-6 w-6 shrink-0 rounded-[7px]" />
                <span className="truncate">{c.label}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t border-line px-3 py-(--nav-gap)">
        <SchoolMuleHome href="/student" />
        <StudentUserCard />
      </div>
    </aside>
  )
}

// The bottom card: who is signed in, and a menu with Change avatar and Sign out.
function StudentUserCard() {
  const username = useUserStore((s) => s.user.username)
  const avatar = useUserStore((s) => s.user.avatar ?? null)
  const photoUrl = useUserStore((s) => s.user.photoUrl ?? null)
  const notify = useNotificationStore((s) => s.showNotification)
  const { me } = useStudentMe()
  const [menuOpen, setMenuOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  // The login's own pick, else the one the teacher picked (R12): the same face Home shows (final review M5).
  const ownAvatar = avatar ?? me?.user.avatar ?? null
  const shownAvatar = ownAvatar ?? me?.student.avatar ?? null

  // An open menu takes the focus (its first item); arrows move through it, Escape closes it back onto ⋮ (M13).
  useEffect(() => {
    if (menuOpen) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [menuOpen])
  const onMenuKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const at = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      items[(at + step + items.length) % items.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (event.key === 'Tab') {
      setMenuOpen(false)
    }
  }

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const name = me?.student.name ?? username ?? ''

  const save = async (next: AvatarSpec) => {
    const res = await saveAvatar(next)
    const store = useUserStore.getState()
    store.setUser({ ...store.user, avatar: res.data.avatar })
    notify('Avatar saved', 'success')
  }

  return (
    <div ref={cardRef} className="relative">
      <div className="flex items-center gap-3 p-1.5">
        <Avatar student name={name || 'You'} avatar={shownAvatar} photoUrl={photoUrl} size={40} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-slate-900">{name}</span>
          <span className="truncate text-xs text-slate-500">
            {me ? `${gradeLabel(me.student.grade)} · student` : 'Student'}
          </span>
        </div>
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="Account menu"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900"
        >
          <EllipsisVerticalIcon className="h-5 w-5" />
        </button>
      </div>

      {/* Hidden rather than unmounted: the sign-out confirmation lives inside
          LogoutModal and must outlive the menu closing. */}
      <div
        ref={menuRef}
        role="menu"
        aria-label="Account"
        onKeyDown={onMenuKey}
        className={`absolute bottom-full right-1.5 mb-1 w-48 rounded-xl border border-slate-200 bg-white p-1 shadow-lg ${
          menuOpen ? '' : 'hidden'
        }`}
      >
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          onClick={() => {
            setMenuOpen(false)
            setPickerOpen(true)
          }}
          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
        >
          <FaceSmileIcon className="h-4 w-4 text-slate-400" />
          Change avatar
        </button>
        <LogoutModal
          trigger={(open) => (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                setMenuOpen(false)
                open()
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowRightStartOnRectangleIcon className="h-4 w-4 text-slate-400" />
              Sign out
            </button>
          )}
        />
      </div>

      <AvatarPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Your avatar"
        subtitle="Your teachers see it next to your name."
        name={name}
        student
        value={ownAvatar}
        onSave={save}
      />
    </div>
  )
}

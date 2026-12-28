'use client'

// The dual-role view switch for staff who are also parents, in two places that
// share the same action:
//
//   ViewChoices     the list of their views, in the sidebar's school menu.
//   ViewSwitchRow   a one-line action above the account at the bottom of the
//                   sidebar, which is also the phone's drawer.
//
// Shown during an admin "view as" preview too, exactly as the previewed
// teacher sees it: switching there re-mints the preview in the other portal
// (services/viewSwitch.ts) and the violet bar keeps showing who is viewed.

import React, { useEffect, useState } from 'react'
import { CheckIcon, ArrowsRightLeftIcon } from '@heroicons/react/24/outline'
import { useUserStore } from '@/store/useUserStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { switchView, takeViewSwitchFlash, isView } from '@/services/viewSwitch'
import { getStudentsByParentId } from '@/services/parentStudentService'
import { otherViewFor, viewLabelFor } from '@/lib/viewSwitch'
import { getGradeDisplayName } from '@/lib/schoolUtils'
import { isApiError } from '@/services/apiClient'

type ChildLite = { name: string; grade: string | number | null }

const isParentView = (view: string) => view === 'PARENT'

// What the staff view holds. The session only describes the active view's
// access (parent view carries none), so from the other side an admin view
// is described neutrally rather than promising "everything" to someone an
// access role limits.
const staffBlurb = (view: string, active: { role: string | null; isFullAdmin?: boolean; accessRole?: { name: string } | null }) => {
  if (view !== 'ADMIN') return 'Classes, gradebook, attendance'
  if (active.role !== 'ADMIN') return 'Your admin tools'
  if (active.accessRole?.name) return `What ${active.accessRole.name} allows`
  return active.isFullAdmin === false ? 'Your admin tools' : 'Everything, including the admin panel'
}

const childrenBlurb = (children: ChildLite[] | null) => {
  if (children === null) return 'Your linked children'
  if (children.length === 0) return 'No linked children this year'
  return children
    .map((c) => (c.grade != null ? `${c.name.split(' ')[0]} · ${getGradeDisplayName(c.grade)}` : c.name.split(' ')[0]))
    .join(', ')
}

const useSwitch = () => {
  const notify = useNotificationStore((s) => s.showNotification)
  const [busy, setBusy] = useState(false)
  const go = async (view: string) => {
    if (busy || !isView(view)) return
    setBusy(true)
    try {
      await switchView(view)
    } catch (err) {
      setBusy(false)
      notify(isApiError(err) ? err.message : "Couldn't switch view. Please try again.", 'error')
    }
  }
  return { busy, go }
}

/** Says which view someone landed in, once, right after the reload that completed a switch. The sidebar, on every page, runs it. */
export function useViewSwitchFlash() {
  const notify = useNotificationStore((s) => s.showNotification)
  useEffect(() => {
    const flash = takeViewSwitchFlash()
    if (flash) notify(flash, 'success')
  }, [notify])
}

export const ViewChoices: React.FC<{ onChosen: () => void }> = ({ onChosen }) => {
  const user = useUserStore((s) => s.user)
  const { busy, go } = useSwitch()
  const [children, setChildren] = useState<ChildLite[] | null>(null)
  const role = user.role ?? ''

  // Loaded each time the menu opens, so the Parent row can name them.
  useEffect(() => {
    if (!user.id) return
    getStudentsByParentId(user.id)
      .then((res) =>
        setChildren(
          (res.data ?? []).map((link) => ({ name: link.student?.name || 'Student', grade: link.student?.grade ?? null })),
        ),
      )
      .catch(() => setChildren([]))
  }, [user.id])

  return (
    <div role="radiogroup" aria-label="View">
      {(user.roles ?? []).map((view) => {
        const active = view === role
        return (
          <button
            key={view}
            role="radio"
            aria-checked={active}
            type="button"
            disabled={busy || active}
            onClick={() => {
              onChosen()
              go(view)
            }}
            className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${active ? '' : 'cursor-pointer hover:bg-fill disabled:cursor-wait'}`}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-slate-900">{viewLabelFor(view).replace(' view', '')}</span>
              <span className="block truncate text-xs text-slate-500">{isParentView(view) ? childrenBlurb(children) : staffBlurb(view, user)}</span>
            </span>
            {active && <CheckIcon className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

export const ViewSwitchRow: React.FC = () => {
  const user = useUserStore((s) => s.user)
  const { busy, go } = useSwitch()
  const target = otherViewFor(user)
  if (!target) return null
  const toParent = isParentView(target)
  return (
    <button
      type="button"
      onClick={() => go(target)}
      disabled={busy}
      className={`flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:cursor-wait disabled:opacity-60 lg:h-9 ${
        toParent ? 'bg-amber-100 text-amber-800 hover:bg-amber-200' : 'bg-accent-soft text-accent-strong hover:bg-cyan-200'
      }`}
    >
      <ArrowsRightLeftIcon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span className="truncate">{toParent ? 'Switch to Parent view' : `Back to ${viewLabelFor(target)}`}</span>
    </button>
  )
}

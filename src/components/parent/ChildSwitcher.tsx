'use client'

import React, { useEffect } from 'react'
import { Squares2X2Icon } from '@heroicons/react/24/outline'
import { useUserStore } from '@/store/useUserStore'
import {
  ALL_CHILDREN,
  useSelectedChildStore,
  useChildStoreHydrated,
} from '@/store/useSelectedChildStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { getStudentsByParentId } from '@/services/parentStudentService'
import Avatar from '@/components/avatar/Avatar'

/**
 * Persistent child selector shown at the top of the parent sidebar.
 * "All children" renders every child stacked on data pages; picking a
 * child filters the whole portal. Selection persists across reloads.
 */
const ChildSwitcher: React.FC = () => {
  const user = useUserStore((s) => s.user)
  const children = useSelectedChildStore((s) => s.children)
  const selectedChildId = useSelectedChildStore((s) => s.selectedChildId)
  const setChildren = useSelectedChildStore((s) => s.setChildren)
  const selectChild = useSelectedChildStore((s) => s.selectChild)
  const hydrated = useChildStoreHydrated()
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId) // refetch when the selected school year changes

  useEffect(() => {
    if (!user?.id || user.role !== 'PARENT') return
    getStudentsByParentId(user.id)
      .then((res) => {
        const list = (res.data || []).map((link) => ({
          studentId: link.studentId,
          name: link.student?.name || 'Unnamed Student',
          grade: link.student?.grade ?? null,
          avatar: link.student?.avatar ?? null,
          photoUrl: link.student?.photoUrl ?? null,
        }))
        setChildren(list)
      })
      .catch(() => {})
  }, [user?.id, user?.role, setChildren, selectedYearId])

  if (!hydrated || children.length === 0) return null

  const rowClass = (active: boolean) =>
    `flex w-full min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1 text-left text-[15px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 lg:min-h-11 ${
      active ? 'bg-amber-100 font-medium text-amber-800' : 'text-(--side-text) hover:bg-(--side-hover) hover:text-(--side-strong)'
    }`

  return (
    <div role="group" aria-label="Whose information to show">
      <div className="space-y-0.5">
        <button type="button" aria-pressed={selectedChildId === ALL_CHILDREN} onClick={() => selectChild(ALL_CHILDREN)} className={rowClass(selectedChildId === ALL_CHILDREN)}>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-700">
            <Squares2X2Icon className="h-4 w-4 text-white" aria-hidden="true" />
          </span>
          All children
        </button>

        {children.map((child) => {
          const active = selectedChildId === child.studentId
          return (
            <button key={child.studentId} type="button" aria-pressed={active} onClick={() => selectChild(child.studentId)} className={rowClass(active)}>
              <Avatar student name={child.name} avatar={child.avatar} photoUrl={child.photoUrl} size={28} />
              <span className="min-w-0 flex-1 truncate">{child.name}</span>
              {child.grade != null && <span className={`shrink-0 text-xs font-normal ${active ? 'text-amber-800' : 'text-(--side-muted)'}`}>{/^\d/.test(String(child.grade)) ? `Grade ${child.grade}` : child.grade}</span>}
            </button>
          )
        })}
      </div>
      <div className="mx-3 my-2.5 border-t border-(--side-line)" />
    </div>
  )
}

export default ChildSwitcher

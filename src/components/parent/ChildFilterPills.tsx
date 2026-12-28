'use client'

import React from 'react'
import {
  ALL_CHILDREN,
  useSelectedChildStore,
} from '@/store/useSelectedChildStore'
import ChildAvatar from './ChildAvatar'

/**
 * Horizontal student filter pills for page toolbars. Drives the same
 * selected-child store as the sidebar switcher, so both stay in sync.
 */
const ChildFilterPills: React.FC = () => {
  const children = useSelectedChildStore((s) => s.children)
  const selectedChildId = useSelectedChildStore((s) => s.selectedChildId)
  const selectChild = useSelectedChildStore((s) => s.selectChild)

  if (children.length === 0) return null

  const pill = (on: boolean) =>
    `inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600 lg:h-9 ${
      on ? 'bg-amber-100 font-medium text-amber-950' : 'bg-fill text-slate-700 hover:bg-slate-200'
    }`

  return (
    <div role="group" aria-label="Child" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <button
        type="button"
        aria-pressed={selectedChildId === ALL_CHILDREN}
        onClick={() => selectChild(ALL_CHILDREN)}
        className={`${pill(selectedChildId === ALL_CHILDREN)} px-4`}
      >
        All
      </button>
      {children.map((child) => (
        <button
          key={child.studentId}
          type="button"
          aria-pressed={selectedChildId === child.studentId}
          onClick={() => selectChild(child.studentId)}
          title={child.name}
          className={`${pill(selectedChildId === child.studentId)} pl-1.5 pr-3.5`}
        >
          <ChildAvatar studentId={child.studentId} name={child.name} avatar={child.avatar} size={28} />
          {child.name.split(' ')[0]}
        </button>
      ))}
    </div>
  )
}

export default ChildFilterPills

// File: src/components/classes/settings/SectionNav.tsx
'use client'

import React from 'react'
import { classStickyTop } from '@/lib/classStickyHeader'

export interface SectionNavItem {
  id: string
  label: string
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>
}

interface SectionNavProps {
  sections: SectionNavItem[]
  activeId: string | null
  onNavigate: (id: string) => void
  variant: 'desktop' | 'mobile'
}

/**
 * In-page "On this page" navigator. Desktop: sticky vertical rail beside the
 * content. Mobile: sticky horizontal chip bar under the class tabs (which stay
 * on screen under the navbar). Items are buttons (not anchors) so the
 * JS-driven offset scroll isn't fought by the browser's native hash jump.
 */
const SectionNav: React.FC<SectionNavProps> = ({ sections, activeId, onNavigate, variant }) => {
  if (variant === 'mobile') {
    return (
      <div
        className="lg:hidden sticky z-10 -mx-4 px-4 py-2 bg-white border-b border-line overflow-x-auto"
        style={{ top: classStickyTop() }}
      >
        <div className="flex gap-2 w-max">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm whitespace-nowrap transition-colors cursor-pointer ${
                activeId === id
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <nav className="hidden lg:block w-56 shrink-0 sticky self-start" style={{ top: classStickyTop(20) }}>
      <p className="px-3 mb-2 text-xs font-semibold text-slate-500">
        On this page
      </p>
      <ul className="space-y-1">
        {sections.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <button
              onClick={() => onNavigate(id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all cursor-pointer ${
                activeId === id
                  ? 'bg-accent-soft text-cyan-700 font-medium border border-cyan-100'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
              }`}
            >
              <Icon className="w-5 h-5" />
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default SectionNav

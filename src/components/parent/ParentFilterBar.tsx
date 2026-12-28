'use client'

import React from 'react'
import ChildFilterPills from './ChildFilterPills'

/**
 * Sticky toolbar for parent data pages: student pills on the left, page
 * filters (class, term, ...) on the right. Sticks just below the title row so
 * filters stay reachable while scrolling long multi-child pages.
 */
const ParentFilterBar: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div className="sticky top-page-bar z-20 mb-4 flex flex-col gap-2 bg-white py-1.5 sm:flex-row sm:items-center sm:gap-3">
    <div className="min-w-0 flex-1">
      <ChildFilterPills />
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
)

export default ParentFilterBar

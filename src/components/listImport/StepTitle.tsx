'use client'

// A step's heading. When the step changes it takes the keyboard and comes into
// view, so nobody is left on a button that has gone.

import { useEffect, useRef, type ReactNode } from 'react'

export default function StepTitle({ take, children }: { /** The step was just moved to. */ take: boolean; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!take) return
    window.scrollTo({ top: 0 })
    ref.current?.focus({ preventScroll: true })
  }, [take])
  return <h2 ref={ref} tabIndex={-1} className="font-display text-xl font-semibold text-slate-900 focus:outline-none">{children}</h2>
}

'use client'
// The quick check: the backend's own lines, lessons against periods for each class and person.
// Nothing is worked out here.

import { AlertTriangle, Check } from 'lucide-react'
import type { QuickCheck } from '@/lib/timetable/types'
import { QUICK } from '../copy'

export default function QuickCheckPanel({ check, note }: { check: QuickCheck | null; note?: string | null }) {
  if (!check || check.items.length === 0) return null
  return (
    <section aria-labelledby="tt-quick" className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5">
      <h2 id="tt-quick" className="font-display text-lg font-semibold text-slate-900">{check.fits ? QUICK.fits : QUICK.doesNotFit}</h2>
      <ul className="flex flex-col gap-2.5">
        {check.items.map((item, i) => (
          <li key={i} className="flex gap-2.5 text-sm leading-snug text-slate-900">
            {item.ok ? (
              <Check className="mt-px size-[18px] flex-none text-accent" strokeWidth={2} aria-hidden />
            ) : (
              <AlertTriangle className="mt-px size-[18px] flex-none text-amber-600" strokeWidth={2} aria-hidden />
            )}
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="text-[13px] text-slate-500">{note ?? ''}</p>
    </section>
  )
}

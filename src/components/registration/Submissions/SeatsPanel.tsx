'use client'

// How many seats of a form are taken, over its responses. Only the office sees numbers.

import { seatLines, seatWords } from '@/lib/formSeats'
import type { SeatCounts } from '@/services/types/registration'

export default function SeatsPanel({ counts }: { counts: SeatCounts | null | undefined }) {
  const lines = seatLines(counts)
  if (!counts || lines.length === 0) return null
  return (
    <section aria-label="Seats" className="mb-6 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-sm font-semibold text-slate-900">Seats{counts.fieldLabel && counts.total === null && <span className="font-normal text-slate-500"> by {counts.fieldLabel}</span>}</h2>
        <p className="text-xs text-slate-500">{counts.whenFull === 'waitlist' ? 'When full, families join the waitlist.' : 'When full, the form takes nobody else.'}</p>
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        {lines.map((l, i) => (
          <li key={`${l.label}-${i}`} className="min-w-0 text-sm">
            <p className="truncate font-medium text-slate-900">{l.label}</p>
            <p className={l.full ? 'font-medium text-amber-800' : 'text-slate-600'}>{seatWords(l)}</p>
            <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${l.full ? 'bg-amber-500' : 'bg-cyan-500'}`} style={{ width: `${l.seats ? Math.min(100, (l.taken / l.seats) * 100) : 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

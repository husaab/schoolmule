// src/components/observe/schools/SchoolPlanCell.tsx
// One school's plan in the Schools table: its state, what it pays or when its
// trial ends, and the owner's three actions. A school made in Observe never
// pays, so it has none.
'use client'

import { observeBilling } from '@/lib/billing'
import type { ObserveSchool } from '@/services/types/observeSchools'
import type { SchoolBillingAction } from './SchoolBillingModal'

const TONE = { neutral: 'text-slate-300', good: 'text-emerald-300', warn: 'text-amber-300', bad: 'text-rose-300' }
const LINK = 'cursor-pointer rounded font-medium text-cyan-300 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400'

export default function SchoolPlanCell({ school, onAction }: { school: ObserveSchool; onAction: (action: SchoolBillingAction) => void }) {
  if (!school.billing) return <span className="text-slate-500">–</span>
  const { label, tone, facts } = observeBilling(school.billing, new Date())
  const { plan, exempt, customMonthlyCents } = school.billing
  // With a subscription there is no trial to extend.
  const paying = plan !== null

  return (
    <div className="space-y-0.5">
      <div className={`font-medium ${TONE[tone]}`}>{label}</div>
      {facts.map((fact) => <div key={fact}>{fact}</div>)}
      {school.origin === 'self_serve' && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
          {!exempt && !paying && <button type="button" className={LINK} aria-label={`Extend the trial of ${school.name}`} onClick={() => onAction('trial')}>Extend trial</button>}
          {!exempt && <button type="button" className={LINK} aria-label={`Set a monthly price for ${school.name}`} onClick={() => onAction('price')}>{customMonthlyCents === null ? 'Set price' : 'Change price'}</button>}
          <button type="button" className={LINK} aria-label={exempt ? `End the exemption of ${school.name}` : `Make ${school.name} exempt from paying`} onClick={() => onAction('exempt')}>{exempt ? 'End exemption' : 'Make exempt'}</button>
        </div>
      )}
    </div>
  )
}

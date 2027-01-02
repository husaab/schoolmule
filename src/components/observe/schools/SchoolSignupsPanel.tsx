// src/components/observe/schools/SchoolSignupsPanel.tsx
// Observe → Schools → Sign-ups: who started making a school on /start lately,
// and how far each one got.
'use client'

import { useCallback, useEffect, useState } from 'react'
import Panel from '@/components/observe/Panel'
import StateBlock from '@/components/observe/StateBlock'
import { SchoolPill } from '@/components/observe/pills'
import { fmtDateTime, timeAgo } from '@/components/observe/format'
import { signupCountsLine, signupSource, signupStateLabel } from '@/lib/observeSchools'
import { listSchoolSignups } from '@/services/observeSchoolsService'
import type { SchoolSignups, SchoolSignupState } from '@/services/types/observeSchools'

const STATE_TONE: Record<SchoolSignupState, string> = {
  code_sent: 'text-slate-400',
  has_account: 'text-slate-400',
  proven: 'text-amber-300',
  created: 'text-emerald-300',
}

export default function SchoolSignupsPanel() {
  const [signups, setSignups] = useState<SchoolSignups | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    listSchoolSignups().then(
      (answer) => {
        setSignups(answer)
        setError(null)
      },
      (err: unknown) => setError(err instanceof Error && err.message ? err.message : "The sign-ups couldn't be loaded"),
    )
  }, [])
  useEffect(load, [load])

  return (
    <Panel
      title="Sign-ups"
      subtitle={signups ? `People starting their own school at /start. ${signupCountsLine(signups.counts.last7Days)}.` : 'People starting their own school at /start'}
      padded={false}
    >
      {!signups ? (
        error ? <StateBlock kind="error" message={error} onRetry={load} /> : <StateBlock kind="loading" className="px-5" />
      ) : signups.recent.length === 0 ? (
        <StateBlock kind="empty" message="Nobody has started a school yet" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-y border-white/[0.06] text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th scope="col" className="px-5 py-2 font-semibold">Person</th>
                <th scope="col" className="px-3 py-2 font-semibold">How</th>
                <th scope="col" className="px-3 py-2 font-semibold">Got to</th>
                <th scope="col" className="px-3 py-2 font-semibold">School</th>
                <th scope="col" className="px-3 py-2 font-semibold">Heard from</th>
                <th scope="col" className="px-5 py-2 text-right font-semibold">Started</th>
              </tr>
            </thead>
            <tbody>
              {signups.recent.map((s) => (
                <tr key={`${s.createdAt}:${s.email}`} className="border-b border-white/[0.04] last:border-0">
                  <td className="px-5 py-2.5">
                    <div className="font-medium text-slate-100">{s.fullName}</div>
                    <div className="text-xs text-slate-500">{s.email}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-400">{s.method === 'google' ? 'Google' : 'Email code'}</td>
                  <td className={`px-3 py-2.5 text-xs font-medium ${STATE_TONE[s.state]}`}>{signupStateLabel(s.state)}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{s.schoolCode ? <SchoolPill school={s.schoolCode} /> : '–'}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-400">{signupSource(s) ?? '–'}</td>
                  <td className="px-5 py-2.5 text-right text-xs text-slate-400" title={fmtDateTime(s.createdAt)}>{timeAgo(s.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

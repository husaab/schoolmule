'use client'
// The top of the sidebar: the school, the year being viewed, for staff who are
// also parents the view, and for a new school's admins the free trial. When there is something to choose it opens a
// menu; otherwise it is the way home.

import Link from 'next/link'
import { CheckIcon, ChevronDownIcon } from '@heroicons/react/24/outline'
import TrialLine from '@/components/billing/TrialLine'
import SchoolLogo from '@/components/branding/SchoolLogo'
import { ViewChoices, useViewSwitchFlash } from '@/components/navbar/ViewSwitcher'
import { useSchoolYears, usePastYear } from '@/hooks/useSchoolYears'
import { roleHome } from '@/lib/authRouting'
import { trialLineFor } from '@/lib/schoolSetup'
import { userSchoolName } from '@/lib/schoolUtils'
import { canSwitchViews, viewLabelFor } from '@/lib/viewSwitch'
import { useUserStore } from '@/store/useUserStore'
import SidebarPopover from './SidebarPopover'

const HEAD = 'px-2.5 pb-1 pt-1.5 text-xs text-slate-500'

export default function SchoolMenu() {
  const user = useUserStore((s) => s.user)
  const { years, selected, selectYear } = useSchoolYears()
  const past = usePastYear()
  useViewSwitchFlash()

  const dual = canSwitchViews(user)
  // One year that is already the current one leaves nothing to choose; a lone draft year must stay pickable.
  const pickYear = years.length > 1 || (years.length === 1 && !selected?.isActive)
  const current = years.find((y) => y.isActive)
  const under = [selected?.label ?? (years.length ? 'Choose a school year' : null), dual ? viewLabelFor(user.role) : null].filter(Boolean).join(' · ')
  const trial = trialLineFor(user, new Date())

  const face = (
    <>
      <SchoolLogo mark schoolCode={user.school ?? null} logoUrl={user.schoolLogoUrl} name={user.schoolName} size={52} className="ring-0!" />
      <span className="min-w-0 flex-1 text-left">
        <span className="line-clamp-2 text-[15px] font-semibold leading-5 text-slate-900">{userSchoolName(user) || 'SchoolMule'}</span>
        {under && <span className={`mt-0.5 block truncate text-[13px] leading-4 ${past || !selected ? 'text-amber-700' : 'text-slate-500'}`}>{under}</span>}
      </span>
    </>
  )
  const box = 'side-card flex w-full min-w-0 items-center gap-3 p-2.5 pr-3 transition-colors hover:bg-cyan-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent'

  return (
    <div className="min-w-0 flex-1">
      {!pickYear && !dual ? (
        <Link href={roleHome(user.role)} className={box}>{face}</Link>
      ) : (
        <SidebarPopover
          label="School year and view"
          side="below"
          width={280}
          trigger={(props) => (
            <button {...props} className={`${box} cursor-pointer`}>
              {face}
              <ChevronDownIcon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            </button>
          )}
        >
          {(close) => (
            <div className="p-1.5">
              {pickYear && (
                <>
                  <p className={HEAD}>School year</p>
                  <div role="radiogroup" aria-label="School year">
                    {years.map((y) => {
                      const on = y.schoolYearId === selected?.schoolYearId
                      return (
                        <button
                          key={y.schoolYearId}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => { close(); if (!on) selectYear(y.schoolYearId) }}
                          className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 text-left text-sm text-slate-900 transition-colors hover:bg-fill"
                        >
                          <span className={on ? 'font-medium' : ''}>{y.label}</span>
                          {y.isActive && <span className="text-xs text-slate-500">Current</span>}
                          {on && <CheckIcon className="ml-auto h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
              {pickYear && dual && <div className="mx-2.5 my-1.5 border-t border-line" />}
              {dual && (
                <>
                  <p className={HEAD}>View SchoolMule as</p>
                  <ViewChoices onChosen={close} />
                </>
              )}
            </div>
          )}
        </SidebarPopover>
      )}

      {/* Under the card, not in it: it can be a link of its own. Lined up with the name beside the 52px logo.
          .side-head keeps its band behind the card's upper half with this line under it. */}
      {trial && <div data-side-trial="" className="flex h-6 items-end pl-[4.625rem]"><TrialLine text={trial} className="block max-w-full truncate text-[13px] leading-4" /></div>}

      {past && (
        <div className="mx-1.5 mt-1 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs text-amber-800">
          {past.label}{past.note && `, ${past.note}`}.
          {current && (
            <button type="button" onClick={() => selectYear(current.schoolYearId)} className="ml-1 cursor-pointer font-semibold underline underline-offset-2">
              Go to {current.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

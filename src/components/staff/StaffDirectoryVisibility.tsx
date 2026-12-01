'use client'

// "Who can see it" on Admin Panel → Staff Directory: families and staff, or
// staff only. Two radio tiles, saved the moment one is picked. Staff only
// takes Staff Directory out of the parent menu and the API refuses the list
// to parents (and to staff in their parent view). Students never see it.

import React, { useEffect } from 'react'
import { CheckCircleIcon, LockClosedIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { useStaffDirectoryStore } from '@/store/useStaffDirectoryStore'
import { useNotificationStore } from '@/store/useNotificationStore'

type Choice = { value: boolean; title: string; body: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }

const CHOICES: Choice[] = [
  {
    value: true,
    title: 'Families and staff',
    body: 'Parents find it under Staff Directory in the parent portal and the app.',
    icon: UserGroupIcon,
  },
  {
    value: false,
    title: 'Staff only',
    body: 'Hidden from families. Staff still see it here and on their dashboard.',
    icon: LockClosedIcon,
  },
]

const StaffDirectoryVisibility: React.FC<{ school: string }> = ({ school }) => {
  const visible = useStaffDirectoryStore((s) => (s.school === school ? s.visibleToFamilies : null))
  const load = useStaffDirectoryStore((s) => s.load)
  const save = useStaffDirectoryStore((s) => s.setVisibleToFamilies)
  const notify = useNotificationStore((s) => s.showNotification)
  const [saving, setSaving] = React.useState<boolean | null>(null)

  useEffect(() => {
    void load(school, true)
  }, [school, load])

  const pick = async (value: boolean) => {
    if (value === visible || saving !== null) return
    setSaving(value)
    try {
      const saved = await save(school, value)
      notify(saved ? 'Families can see the staff directory' : 'The staff directory is now staff only', 'success')
    } catch (err) {
      notify(err instanceof Error && err.message ? err.message : 'Couldn’t change who can see it', 'error')
    } finally {
      setSaving(null)
    }
  }

  return (
    <fieldset className="mb-8" disabled={visible === null}>
      <legend className="mb-3 text-sm font-semibold text-slate-900">Who can see it</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {CHOICES.map(({ value, title, body, icon: Icon }) => {
          const selected = visible === value
          const busy = saving === value
          return (
            <label
              key={title}
              className={`relative flex cursor-pointer items-start gap-3.5 rounded-2xl border bg-white px-4 py-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan-500 has-[:focus-visible]:ring-offset-2 ${
                selected ? 'border-cyan-500 ring-1 ring-cyan-500' : 'border-slate-200 hover:border-slate-300'
              } ${visible === null ? 'animate-pulse cursor-default' : ''}`}
            >
              <input
                type="radio"
                name="staff-directory-visibility"
                className="sr-only"
                checked={selected}
                onChange={() => void pick(value)}
              />
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  selected ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 pr-6">
                <span className="block text-sm font-semibold text-slate-900">{title}</span>
                <span className="mt-0.5 block text-sm leading-snug text-slate-500">{body}</span>
              </span>
              {selected && !busy && <CheckCircleIcon className="absolute right-3.5 top-3.5 h-5 w-5 text-cyan-600" aria-hidden="true" />}
              {busy && (
                <svg className="absolute right-3.5 top-3.5 h-5 w-5 animate-spin text-cyan-600" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

export default StaffDirectoryVisibility

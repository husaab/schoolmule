// src/app/(user)/observe/schools/page.tsx
// Observe → Schools: every school on SchoolMule. Create one (name, logo,
// administrators to invite), place it on the public /signup directory and
// reorder it there, edit its name and logo, invite or withdraw its
// administrators, suspend or resume it, look after its plan (a longer trial, a
// price of its own, never paying), and delete an empty one. Below them,
// who has been starting schools on /start. Owner only (the API checks).
'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowDownIcon, ArrowTopRightOnSquareIcon, ArrowUpIcon, PauseCircleIcon, PencilSquareIcon, PlayCircleIcon, PlusIcon, TrashIcon, UserPlusIcon,
} from '@heroicons/react/24/outline'
import Panel from '@/components/observe/Panel'
import StateBlock from '@/components/observe/StateBlock'
import { SchoolPill, SelfServePill, SuspendedPill } from '@/components/observe/pills'
import { fmtDateTime } from '@/components/observe/format'
import SchoolLogo from '@/components/branding/SchoolLogo'
import SchoolFormModal from '@/components/observe/schools/SchoolFormModal'
import SchoolBillingModal, { type SchoolBillingAction } from '@/components/observe/schools/SchoolBillingModal'
import SchoolPlanCell from '@/components/observe/schools/SchoolPlanCell'
import SchoolAdminsModal from '@/components/observe/schools/SchoolAdminsModal'
import SchoolMediaModal from '@/components/observe/schools/SchoolMediaModal'
import SchoolCreditsModal from '@/components/observe/schools/SchoolCreditsModal'
import SchoolSignupsPanel from '@/components/observe/schools/SchoolSignupsPanel'
import SchoolStatusModal from '@/components/observe/schools/SchoolStatusModal'
import { formatSize } from '@/lib/media/library'
import DeleteSchoolModal from '@/components/observe/schools/DeleteSchoolModal'
import { adminSummary, highSchoolCell } from '@/lib/observeSchools'
import { trialLabel } from '@/lib/schoolSetup'
import { SIZE_BANDS } from '@/lib/schoolStart'
import { getSchoolSlug } from '@/lib/schoolUtils'
import { listSchools, moveSchool } from '@/services/observeSchoolsService'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

const iconButton =
  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-30'

export default function ObserveSchoolsPage() {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [schools, setSchools] = useState<ObserveSchool[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const [form, setForm] = useState<{ open: boolean; school: ObserveSchool | null }>({ open: false, school: null })
  const [adminsFor, setAdminsFor] = useState<ObserveSchool | null>(null)
  const [mediaFor, setMediaFor] = useState<ObserveSchool | null>(null)
  const [creditsFor, setCreditsFor] = useState<ObserveSchool | null>(null)
  const [billingFor, setBillingFor] = useState<{ school: ObserveSchool; action: SchoolBillingAction } | null>(null)
  const [statusFor, setStatusFor] = useState<ObserveSchool | null>(null)
  const [deleting, setDeleting] = useState<ObserveSchool | null>(null)

  const load = useCallback(async () => {
    try {
      setSchools(await listSchools())
      setError(null)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "The schools couldn't be loaded")
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const move = async (school: ObserveSchool, direction: 'up' | 'down') => {
    setMoving(school.code)
    try {
      await moveSchool(school.code, direction)
      await load()
    } catch (err) {
      showNotification(err instanceof Error && err.message ? err.message : "The school couldn't be moved", 'error')
    } finally {
      setMoving(null)
    }
  }

  if (error && !schools) return <StateBlock kind="error" message={error} onRetry={load} />
  if (!schools) return <StateBlock kind="loading" />

  const listed = schools.filter((s) => s.showOnSignup)
  const hidden = schools.filter((s) => !s.showOnSignup)
  // Nothing about plans while the server has them off.
  const plans = schools.some((s) => s.billing)

  const row = (school: ObserveSchool, index: number, group: ObserveSchool[]) => (
    <tr key={school.code} className="border-b border-white/[0.04] last:border-0">
      <td className="px-5 py-3">
        <div className="flex items-center gap-3">
          <SchoolLogo schoolCode={school.code} logoUrl={school.logoUrl} name={school.name} size={40} />
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-100">{school.name}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <SchoolPill school={school.code} />
              {school.origin === 'self_serve' && <SelfServePill />}
              {school.status === 'suspended' && <SuspendedPill />}
              {school.activeYear && <span>{school.activeYear}</span>}
            </div>
            {(school.founderEmail || school.trialEndsAt) && (
              <div className="mt-1 text-xs text-slate-400">
                {[school.founderEmail, SIZE_BANDS.find((b) => b.value === school.sizeBand)?.label.concat(' students')].filter(Boolean).join(' · ')}
                {school.trialEndsAt && !school.billing && <span className="block" title={fmtDateTime(school.trialEndsAt)}>{trialLabel(school.trialEndsAt, new Date())}</span>}
              </div>
            )}
            {school.status === 'suspended' && school.suspendedReason && (
              <div className="mt-1 max-w-xs text-xs text-rose-300">{school.suspendedReason}</div>
            )}
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-xs">
        {school.showOnSignup ? (
          <div className="flex items-center gap-1">
            <span className="w-6 tabular-nums text-slate-300">{school.position}</span>
            <button type="button" className={iconButton} aria-label={`Move ${school.name} up`} disabled={index === 0 || moving !== null} onClick={() => void move(school, 'up')}>
              <ArrowUpIcon className="h-4 w-4" />
            </button>
            <button type="button" className={iconButton} aria-label={`Move ${school.name} down`} disabled={index === group.length - 1 || moving !== null} onClick={() => void move(school, 'down')}>
              <ArrowDownIcon className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <span className="text-slate-500">Hidden</span>
        )}
      </td>
      <td className="px-3 py-3 text-xs text-slate-400">{adminSummary(school.activeAdmins, school.pendingAdmins)}</td>
      <td className="px-3 py-3 text-xs tabular-nums text-slate-400">
        {school.users} {school.users === 1 ? 'account' : 'accounts'} · {school.students} {school.students === 1 ? 'student' : 'students'}
      </td>
      {plans && (
        <td className="px-3 py-3 text-xs tabular-nums text-slate-400">
          <SchoolPlanCell school={school} onAction={(action) => setBillingFor({ school, action })} />
        </td>
      )}
      <td className="px-3 py-3 text-xs text-slate-400">
        {school.highSchool ? (
          <button
            type="button"
            onClick={() => setCreditsFor(school)}
            aria-label={`High school of ${school.name}: ${highSchoolCell(school.highSchool).label}`}
            className="-mx-2 cursor-pointer rounded-lg px-2 py-1 text-left transition-colors hover:bg-white/[0.06] hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <span className={`block font-medium ${school.highSchool.enabled ? 'text-emerald-300' : 'text-slate-500'}`}>{highSchoolCell(school.highSchool).label}</span>
            <span className={`block ${school.highSchool.creditRequestedAt ? 'text-amber-300' : 'text-slate-500'}`}>{highSchoolCell(school.highSchool).credits}</span>
          </button>
        ) : '–'}
      </td>
      <td className="px-3 py-3 text-xs tabular-nums text-slate-400">
        {school.mediaLibrary ? (
          <button
            type="button"
            onClick={() => setMediaFor(school)}
            aria-label={`Media Library of ${school.name}: ${school.mediaLibrary.enabled ? 'on' : 'off'}`}
            className="-mx-2 cursor-pointer rounded-lg px-2 py-1 text-left transition-colors hover:bg-white/[0.06] hover:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <span className={`block font-medium ${school.mediaLibrary.enabled ? 'text-emerald-300' : 'text-slate-500'}`}>{school.mediaLibrary.enabled ? 'On' : 'Off'}</span>
            {(school.mediaLibrary.enabled || school.mediaLibrary.usedBytes > 0) && (
              <>
                <span className="block">{formatSize(school.mediaLibrary.usedBytes)} of {formatSize(school.mediaLibrary.limitBytes)}</span>
                <span className="block text-slate-500">≈ {formatSize(school.mediaLibrary.downloadsThisMonth)} downloaded</span>
              </>
            )}
          </button>
        ) : '–'}
      </td>
      <td className="px-5 py-3">
        <div className="flex items-center justify-end gap-1">
          <Link href={`/signup/${getSchoolSlug(school.code)}`} target="_blank" className={iconButton} aria-label={`Open ${school.name}'s signup page`} title="Signup page">
            <ArrowTopRightOnSquareIcon className="h-4 w-4" />
          </Link>
          <button type="button" className={iconButton} aria-label={`Administrators of ${school.name}`} title="Administrators" onClick={() => setAdminsFor(school)}>
            <UserPlusIcon className="h-4 w-4" />
          </button>
          <button type="button" className={iconButton} aria-label={`Edit ${school.name}`} title="Edit" onClick={() => setForm({ open: true, school })}>
            <PencilSquareIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={iconButton}
            aria-label={`${school.status === 'suspended' ? 'Resume' : 'Suspend'} ${school.name}`}
            title={school.status === 'suspended' ? 'Resume' : 'Suspend'}
            onClick={() => setStatusFor(school)}
          >
            {school.status === 'suspended' ? <PlayCircleIcon className="h-4 w-4" /> : <PauseCircleIcon className="h-4 w-4" />}
          </button>
          <button type="button" className={iconButton} aria-label={`Delete ${school.name}`} title={school.canDelete ? 'Delete' : school.deleteBlockedReason ?? 'Delete'} onClick={() => setDeleting(school)}>
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
      </td>
    </tr>
  )

  const table = (group: ObserveSchool[]) => (
    // `relative` holds the hidden "Actions" heading in the table: without it the page is as wide as the table on a phone, and dialogs open off screen.
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[900px] text-sm">
        <thead>
          <tr className="border-y border-white/[0.06] text-left text-[11px] uppercase tracking-wide text-slate-500">
            <th scope="col" className="px-5 py-2 font-semibold">School</th>
            <th scope="col" className="px-3 py-2 font-semibold">Signup order</th>
            <th scope="col" className="px-3 py-2 font-semibold">Administrators</th>
            <th scope="col" className="px-3 py-2 font-semibold">People</th>
            {plans && <th scope="col" className="px-3 py-2 font-semibold">Plan</th>}
            <th scope="col" className="px-3 py-2 font-semibold">High school</th>
            <th scope="col" className="px-3 py-2 font-semibold">Media Library</th>
            <th scope="col" className="px-5 py-2 text-right font-semibold"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>{group.map((s, i) => row(s, i, group))}</tbody>
      </table>
    </div>
  )

  return (
    <div className="space-y-4">
      <Panel
        title="On the signup page"
        subtitle={`${listed.length} ${listed.length === 1 ? 'school' : 'schools'}, in the order families see them at /signup`}
        padded={false}
        actions={
          <button
            type="button"
            onClick={() => setForm({ open: true, school: null })}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <PlusIcon className="h-4 w-4" />
            New school
          </button>
        }
      >
        {listed.length ? table(listed) : <StateBlock kind="empty" message="No school is on the signup page" />}
      </Panel>

      {hidden.length > 0 && (
        <Panel title="Not on the signup page" subtitle="Test schools, schools you've hidden and new self-serve schools. A self-serve school can still be reached by its own link and by search; the others only by invitation." padded={false}>
          {table(hidden)}
        </Panel>
      )}

      <SchoolSignupsPanel />

      <p className="px-1 text-xs text-slate-500">
        A new school starts with this school year and two terms (Sep 2 to Jan 31, Feb 1 to Jun 30); its administrators can change them in School Settings.
      </p>

      <SchoolFormModal
        isOpen={form.open}
        school={form.school}
        schools={schools}
        onClose={() => setForm({ open: false, school: null })}
        onSaved={() => void load()}
      />
      <SchoolAdminsModal school={adminsFor} onClose={() => setAdminsFor(null)} onChanged={() => void load()} />
      <SchoolCreditsModal school={creditsFor} onClose={() => setCreditsFor(null)} onChanged={() => void load()} />
      <SchoolMediaModal school={mediaFor} onClose={() => setMediaFor(null)} onChanged={() => void load()} />
      <SchoolBillingModal open={billingFor} onClose={() => setBillingFor(null)} onChanged={() => void load()} />
      <SchoolStatusModal school={statusFor} onClose={() => setStatusFor(null)} onChanged={() => void load()} />
      <DeleteSchoolModal school={deleting} onClose={() => setDeleting(null)} onDeleted={() => void load()} />
    </div>
  )
}

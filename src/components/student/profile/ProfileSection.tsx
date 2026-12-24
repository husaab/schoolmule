'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CakeIcon, DocumentTextIcon, ExclamationTriangleIcon, HeartIcon, HomeIcon, IdentificationIcon, PencilIcon, UserIcon } from '@heroicons/react/24/outline'
import { GuardianCard, SectionLabel, clean } from './contact'
import { formatDay, formatStamp, relationLabel } from '@/lib/studentProfile'
import type { GuardianAccount, StudentOverview } from '@/services/types/studentProfile'
import { getSubmissionById } from '@/services/registrationService'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { can } from '@/lib/permissions'
import { Card } from './ui'
import CustomFieldsBlock from './CustomFieldsBlock'

const ACCOUNT_PILL: Record<GuardianAccount['status'], [string, string]> = {
  linked: ['Portal account', 'bg-emerald-50 text-emerald-700'],
  invited: ['Invite sent', 'bg-amber-50 text-amber-700'],
  none: ['No portal access', 'bg-slate-100 text-slate-500'],
}

// Who the student is and how to reach their family: the first thing on the
// profile's Overview, above their progress.
const ProfileSection: React.FC<{
  overview: StudentOverview
  onEdit: (() => void) | null
}> = ({ overview, onEdit }) => {
  const s = overview.student
  const dob = clean(s.dateOfBirth)
  const address = clean(s.address)
  const healthCard = clean(s.healthCardNumber)
  const medical = clean(s.medicalNotes)
  const gender = s.gender === 'female' ? 'Female' : s.gender === 'male' ? 'Male' : null
  const emergency = clean(s.emergencyContact)

  return (
    <div className="space-y-6">
      <Card title="Guardians" subtitle="On file from registration or manual entry">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <GuardianCard role="Mother" person={s.mother} />
          <GuardianCard role="Father" person={s.father} />
        </div>

        <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
          <SectionLabel>Parent portal access</SectionLabel>
          {overview.guardianAccounts.length === 0 ? (
            <p className="text-sm text-slate-400">No guardians linked yet. An admin can link them under Admin Panel → Parent Relations.</p>
          ) : (
            <ul className="divide-y divide-slate-50">
              {overview.guardianAccounts.map((g) => {
                const [label, cls] = ACCOUNT_PILL[g.status]
                return (
                  <li key={g.linkId} className="flex items-center justify-between gap-4 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {clean(g.name) ?? 'Unnamed guardian'} <span className="text-xs font-normal text-slate-400">· {relationLabel(g.relation)}</span>
                      </p>
                      <p className="truncate text-xs text-slate-500">{clean(g.email) ?? 'No email'}</p>
                    </div>
                    <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </Card>

      <Card
        title="Details"
        action={
          onEdit ? (
            <button onClick={onEdit} className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-cyan-600 hover:text-cyan-700">
              <PencilIcon className="h-4 w-4" />
              Edit
            </button>
          ) : undefined
        }
      >
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-5">
            <section className="space-y-2">
              <SectionLabel>Homeroom</SectionLabel>
              <p className="flex items-center gap-2 text-sm">
                <UserIcon className="h-4 w-4 flex-shrink-0 text-slate-400" />
                {s.homeroomTeacherName ? (
                  <span className="text-slate-700">{s.homeroomTeacherName}</span>
                ) : (
                  <span className="text-slate-400">No homeroom teacher assigned</span>
                )}
              </p>
            </section>

            <section className="space-y-2">
              <SectionLabel>Personal</SectionLabel>
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-2">
                  <CakeIcon className="h-4 w-4 flex-shrink-0 text-slate-400" />
                  {dob ? (
                    <span className="text-slate-700">
                      {formatDay(dob, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  ) : (
                    <span className="text-slate-400">No date of birth</span>
                  )}
                </p>
                <p className="flex items-center gap-2">
                  <UserIcon className="h-4 w-4 flex-shrink-0 text-slate-400" />
                  {gender ? <span className="text-slate-700">{gender}</span> : <span className="text-slate-400">Gender not set</span>}
                </p>
                <p className="flex items-center gap-2">
                  <IdentificationIcon className="h-4 w-4 flex-shrink-0 text-slate-400" />
                  {healthCard ? <span className="font-mono text-slate-700">{healthCard}</span> : <span className="text-slate-400">No health card number</span>}
                </p>
                <p className="flex items-start gap-2">
                  <HomeIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                  {address ? <span className="text-slate-700">{address}</span> : <span className="text-slate-400">No address</span>}
                </p>
              </div>
            </section>
          </div>

          <section className="space-y-2">
            <SectionLabel>Medical</SectionLabel>
            {medical ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50/70 px-3 py-2.5">
                <HeartIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-500" />
                <MedicalNote text={medical} />
              </div>
            ) : (
              <p className="text-sm text-slate-400">No medical notes on file</p>
            )}
          </section>

          <section className="space-y-2">
            <SectionLabel>Emergency contact</SectionLabel>
            {emergency ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2.5">
                <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" />
                <span className="text-sm text-amber-900">{emergency}</span>
              </div>
            ) : (
              <p className="text-sm text-slate-400">No emergency contact on file</p>
            )}
          </section>
        </div>

        <CustomFieldsBlock data={s.customFields} />

        <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-400">
          <p>
            Added {formatStamp(s.createdAt)} · Updated {formatStamp(s.lastModifiedAt)}
          </p>
          {s.sourceSubmissionId && (
            <p className="mt-0.5 inline-flex items-center gap-1 text-slate-500">
              <DocumentTextIcon className="h-3.5 w-3.5" />
              <SourceForm submissionId={s.sourceSubmissionId} />
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}

/** The form the student came from, with its files and signature. Only staff with Forms can open it. */
const SourceForm = ({ submissionId }: { submissionId: string }) => {
  const router = useRouter()
  const canOpen = useUserStore((st) => can(st.user, 'forms'))
  const notify = useNotificationStore((st) => st.showNotification)
  if (!canOpen) return <>Imported from a registration form</>
  const open = async () => {
    try {
      const { data } = await getSubmissionById(submissionId)
      router.push(`/admin-panel/forms/submissions/${data.formId}?submission=${data.submissionId}`)
    } catch {
      notify('That form response isn’t here any more', 'error')
    }
  }
  return (
    <button type="button" onClick={open} className="cursor-pointer font-medium text-cyan-700 hover:underline">
      Imported from a registration form: open it
    </button>
  )
}

// Long notes start clamped so they don't push the student's progress off
// screen; the full text is one click away.
const MEDICAL_CLAMP_CHARS = 240

const MedicalNote = ({ text }: { text: string }) => {
  const [expanded, setExpanded] = useState(false)
  const long = text.length > MEDICAL_CLAMP_CHARS
  return (
    <div className="min-w-0 text-sm text-rose-900">
      <p className={`whitespace-pre-line ${long && !expanded ? 'line-clamp-4' : ''}`}>{text}</p>
      {long && (
        <button onClick={() => setExpanded((v) => !v)} className="mt-1 cursor-pointer text-xs font-semibold text-rose-700 hover:text-rose-900">
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  )
}

export default ProfileSection

'use client'

// One parent–teacher meetings event for the office: Setup (days, hours,
// emails, teachers, opening) and Meetings (every booking, by teacher or by
// family). ?tab=meetings (the old ?tab=board still opens it) and the
// Meetings tab's own filters keep the place on Back and refresh.

import React, { Suspense, useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { ArrowLeftIcon, PencilSquareIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import BackLink from '@/components/shared/BackLink'
import SetupTab from '@/components/meetings/office/SetupTab'
import BoardTab from '@/components/meetings/office/BoardTab'
import MeetingPhasePill from '@/components/meetings/office/MeetingPhasePill'
import ShowMeHow from '@/components/tours/ShowMeHow'
import { inputClass } from '@/components/shared/modalKit'
import { getMeetingSetup, updateMeetingSettings } from '@/services/meetingsService'
import type { MeetingSetup } from '@/services/types/meetings'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useNotificationStore } from '@/store/useNotificationStore'
import { dayShort, joinNames } from '@/lib/meetings'
import PageHeader, { PAGE_GUTTER, headerBack } from '@/components/shell/PageHeader'

const EventContent: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>()
  const filters = useFilterParams()
  const { get, setParams } = filters
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [setup, setSetup] = useState<MeetingSetup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const tab = get('tab') === 'meetings' || get('tab') === 'board' ? 'meetings' : 'setup'

  const reload = useCallback(async () => {
    try {
      setSetup((await getMeetingSetup(eventId)).data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load these meetings')
    }
  }, [eventId])

  useEffect(() => {
    let alive = true
    getMeetingSetup(eventId)
      .then((res) => { if (alive) setSetup(res.data) })
      .catch((err) => { if (alive) setError(err instanceof Error ? err.message : 'Could not load these meetings') })
    return () => { alive = false }
  }, [eventId])

  const rename = async () => {
    if (!setup || renaming == null) return
    const title = renaming.trim()
    setRenaming(null)
    if (!title || title === setup.title) return
    try {
      setSetup((await updateMeetingSettings(setup.eventId, { title })).data)
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Could not rename', 'error')
    }
  }

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title={renaming != null ? (
            <input autoFocus aria-label="Name" className={`${inputClass} !text-xl !font-semibold`} value={renaming}
              onChange={(e) => setRenaming(e.target.value)} onBlur={() => void rename()} onKeyDown={(e) => { if (e.key === 'Enter') void rename(); if (e.key === 'Escape') setRenaming(null) }} />
          ) : setup ? (
            <span className="flex items-center gap-1">
              {setup.title}
              <button type="button" aria-label="Rename" onClick={() => setRenaming(setup.title)} className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-fill hover:text-slate-900"><PencilSquareIcon className="h-5 w-5" /></button>
            </span>
          ) : 'Parent–Teacher Meetings'}
          meta={setup && renaming == null ? `${setup.days.length ? joinNames(setup.days.map((d) => dayShort(d.date))) : 'No days yet'} · ${setup.slotMinutes} minutes each` : undefined}
          back={<BackLink to="/admin-panel/parent-teacher-meetings" className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" /> Parent–Teacher Meetings</BackLink>}
          actions={setup && (
            <>
              <ShowMeHow tour="meetings-setup" fromStep="setup-days" />
              <MeetingPhasePill phase={setup.phase} />
            </>
          )}
        >
          {setup && !error && (
            <div data-tour="meetings.tabs" className={`${PAGE_GUTTER} flex gap-6 border-b border-line`} role="tablist">
              {(['setup', 'meetings'] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setParams({ tab: t === 'setup' ? null : t })}
                  className={`-mb-px cursor-pointer border-b-2 pb-2.5 pt-1.5 text-sm ${tab === t ? 'border-accent font-medium text-slate-900' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
                  {t === 'setup' ? 'Setup' : `Meetings · ${setup.stats.bookings}`}
                </button>
              ))}
            </div>
          )}
        </PageHeader>
        <div className={`${PAGE_GUTTER} pb-10 pt-5`}>
          {error ? (
            <p className="py-16 text-center text-sm text-slate-500">{error}</p>
          ) : !setup ? (
            <div className="flex justify-center py-24"><Spinner size="lg" /></div>
          ) : (
            <>
              {tab === 'setup' ? (
                <SetupTab setup={setup} onChange={setSetup} reload={reload} notify={(m, t) => showNotification(m, t)} />
              ) : (
                <BoardTab eventId={setup.eventId} filters={filters} notify={(m, t) => showNotification(m, t)} />
              )}
            </>
          )}
        </div>
      </main>
    </>
  )
}

export default function MeetingEventPage() {
  return (
    <Suspense fallback={<main className="lg:ml-sidebar pt-page-top min-h-screen bg-white" />}>
      <EventContent />
    </Suspense>
  )
}

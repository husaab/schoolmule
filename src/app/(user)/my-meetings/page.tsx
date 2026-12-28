'use client'

// My Meetings: a teacher's parent–teacher meetings, day by day. The teacher
// list email links here with ?event=&day= (and &print=1 for Print my day).

import React, { Suspense, useEffect } from 'react'
import { ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import TeacherMeetings from '@/components/meetings/teacher/TeacherMeetings'
import ShowMeHow from '@/components/tours/ShowMeHow'
import { useMeetingsStore } from '@/store/useMeetingsStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useFilterParams } from '@/hooks/useFilterParams'
import { dayShort, joinNames } from '@/lib/meetings'
import PageHeader, { PAGE_BODY } from '@/components/shell/PageHeader'

const MyMeetingsContent: React.FC = () => {
  const user = useUserStore((s) => s.user)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const { teacherEvents, loading, loaded, error, loadIfStale, setTeacherEvent } = useMeetingsStore()
  const showNotification = useNotificationStore((s) => s.showNotification)
  const { get, setParams } = useFilterParams()

  useEffect(() => {
    // Reuses the sidebar's load from a moment ago; a year switch loads again.
    if (user?.id) void loadIfStale()
  }, [user?.id, selectedYearId, loadIfStale])

  const events = teacherEvents.filter((e) => e.takingPart)
  const event = events.find((e) => e.eventId === get('event')) ?? events[0]
  const today = new Date().toISOString().slice(0, 10)
  const defaultDay = event?.days.find((d) => d.date >= today)?.dayId ?? event?.days[0]?.dayId ?? ''
  const dayId = event?.days.some((d) => d.dayId === get('day')) ? get('day') : defaultDay

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader
          title="My Meetings"
          meta={event ? `${event.title} · ${joinNames(event.days.map((d) => dayShort(d.date)))}` : undefined}
          actions={<ShowMeHow tour="my-meetings" />}
        />
        <div className={`${PAGE_BODY} max-w-7xl`}>
          {events.length > 1 && (
            <div className="mb-5 flex flex-wrap gap-1.5">
              {events.map((e) => (
                <button key={e.eventId} type="button" aria-pressed={e.eventId === event?.eventId} onClick={() => setParams({ event: e.eventId, day: null })} className={`cursor-pointer rounded-full px-3 py-1.5 text-sm ${e.eventId === event?.eventId ? 'bg-accent-soft font-medium text-slate-900' : 'text-slate-600 hover:bg-fill'}`}>
                  {e.title}
                </button>
              ))}
            </div>
          )}
          {loading && !loaded ? (
            <div className="flex justify-center py-24"><Spinner size="lg" /></div>
          ) : error ? (
            <p className="py-24 text-center text-sm text-slate-500">{error}</p>
          ) : !event ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-20 text-center">
              <ChatBubbleLeftRightIcon className="mx-auto mb-3 h-10 w-10 text-slate-300" />
              <p className="text-sm text-slate-500">You have no parent–teacher meetings coming up.</p>
            </div>
          ) : (
            <>
              {event.status !== 'open' && (
                <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  Booking isn’t open yet. You can set your hours and close times now, before families see them.
                </p>
              )}
              <TeacherMeetings
                event={event}
                dayId={dayId}
                setDayId={(id) => setParams({ event: event.eventId, day: id })}
                autoPrint={get('print') === '1'}
                onPrinted={() => setParams({ print: null })}
                onChange={setTeacherEvent}
                notify={(m, t) => showNotification(m, t)}
              />
            </>
          )}
        </div>
      </main>
    </>
  )
}

export default function MyMeetingsPage() {
  return (
    <Suspense fallback={<div className="flex justify-center py-24"><Spinner size="lg" /></div>}>
      <MyMeetingsContent />
    </Suspense>
  )
}

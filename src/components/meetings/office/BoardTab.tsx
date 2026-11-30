'use client'

// The office's Meetings tab (the page's ?tab=meetings; files and the API still
// say "board"). Two views of the same bookings:
// - By teacher: every teacher's day as a grid, booked, open and closed. Click
//   a booked time to move, switch (in person ↔ phone call) or cancel it (the
//   family is emailed), click an open one to book a family there. "Open or
//   close times" turns clicks on open and closed times into closing and
//   reopening them for that teacher. A search for a family or parent dims
//   everyone else's meetings and counts what it found on each day.
// - By family: every family with its parents, children and all its meetings
//   on every day, filtered by a search and Booked / Not booked yet.
// Download meetings: one PDF of every meeting on a day, or on all days (each
// day's families A to Z for the front desk, then each teacher's schedule),
// phone numbers when ticked.
// The view, day, search and filter live in the URL (?view=family&show=&q=&day=).

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownTrayIcon, ArrowPathIcon, CheckIcon, ClockIcon, EnvelopeIcon, MagnifyingGlassIcon, PhoneIcon, PlusIcon, TableCellsIcon, UserGroupIcon,
} from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import Spinner from '@/components/Spinner'
import PdfViewerModal from '@/components/reports/PdfViewerModal'
import { Button, Field, FormSection, ModalBody, ModalFooter, ModalHeader, RecordFacts, inputClass, selectClass } from '@/components/shared/modalKit'
import type { BoardCell, BoardColumn, MeetingBoard, MeetingFamily } from '@/services/types/meetings'
import {
  closeTeacherTimes, getMeetingBoard, getMeetingBoards, getMeetingFamilies, officeBookMeeting, officeCancelMeeting, officeChangeMeeting,
  openTeacherTimes, printMeetingsDaySheet, searchMeetingFamilies, sendMeetingsLastCall,
} from '@/services/meetingsService'
import {
  dayLong, dayShort, dayToDownload, familyRows, filterFamilyRows, howBody, howChanged, howReady, joinNames, placeLabel, studentsMatching, timeLabel,
  type FamilyRow, type FamilyShow, type HowChoice,
} from '@/lib/meetings'
import { useDebouncedParam, type FilterParams } from '@/hooks/useFilterParams'
import { torontoToday } from '@/lib/bellTimes'
import HowPicker from '../HowPicker'

interface Props {
  eventId: string
  filters: Pick<FilterParams, 'get' | 'setParams' | 'remember'>
  notify: (message: string, type: 'success' | 'error') => void
}

type OpenTime = { dayId: string; start: number; end: number }
type Managing = { dayId: string; column: BoardColumn; cell: BoardCell }
type BookingPreset = { teacherId?: string; time?: OpenTime; family?: MeetingFamily }

const SHOWS: { key: FamilyShow; label: string }[] = [
  { key: 'all', label: 'All families' },
  { key: 'booked', label: 'Booked' },
  { key: 'unbooked', label: 'Not booked yet' },
]

const BoardTab: React.FC<Props> = ({ eventId, filters, notify }) => {
  const [boards, setBoards] = useState<Record<string, MeetingBoard>>({})
  const [first, setFirst] = useState<MeetingBoard | null>(null)
  const [families, setFamilies] = useState<MeetingFamily[] | null>(null)
  const [familiesError, setFamiliesError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useDebouncedParam(filters, 'q')
  const [managing, setManaging] = useState<Managing | null>(null)
  const [booking, setBooking] = useState<BookingPreset | null>(null)
  const [busy, setBusy] = useState(false)
  // "Open or close times": clicks on open and closed times change them.
  const [editTimes, setEditTimes] = useState(false)
  const [pending, setPending] = useState<Set<string>>(new Set())
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pdf, setPdf] = useState<{ url: string; subtitle: string; filename: string } | null>(null)

  const view = filters.get('view') === 'family' ? 'family' : 'teacher'
  const show = (SHOWS.find((s) => s.key === filters.get('show'))?.key ?? 'all') as FamilyShow
  const dayId = filters.get('day') || null

  const load = useCallback(async () => {
    // The families feed the By family list and the search for a parent; the
    // grid still works when they can't be loaded.
    const familiesLoad = getMeetingFamilies(eventId).then(
      (r) => { setFamilies(r.data); setFamiliesError(null) },
      (err) => setFamiliesError(err instanceof Error ? err.message : 'Could not load the families'),
    )
    try {
      const head = (await getMeetingBoards(eventId)).data
      setBoards(Object.fromEntries(head.boards.map((b) => [b.day!.dayId, b])))
      setFirst(head)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the meetings')
    }
    await familiesLoad
  }, [eventId])

  useEffect(() => { void load() }, [load])

  /** Close an open time or reopen a closed one for a teacher, at once on screen, then as the server has it. */
  const toggleTime = async (dayIdOf: string, column: BoardColumn, cell: BoardCell) => {
    const key = `${dayIdOf}|${column.teacherId}|${cell.start}`
    if (pending.has(key) || cell.kind === 'booked') return
    const closing = cell.kind === 'open'
    const flip = (b: MeetingBoard): MeetingBoard => ({
      ...b,
      columns: b.columns.map((c) => c.teacherId !== column.teacherId ? c : {
        ...c,
        open: c.open + (closing ? -1 : 1),
        cells: c.cells.map((x) => x.start === cell.start ? { ...x, kind: closing ? 'closed' as const : 'open' as const } : x),
      }),
    })
    setBoards((all) => (all[dayIdOf] ? { ...all, [dayIdOf]: flip(all[dayIdOf]) } : all))
    setPending((s) => new Set(s).add(key))
    const time = { dayId: dayIdOf, start: cell.start, end: cell.end }
    try {
      if (closing) await closeTeacherTimes(eventId, column.teacherId, time)
      else await openTeacherTimes(eventId, column.teacherId, time)
    } catch (err) {
      notify(err instanceof Error ? err.message : `Could not ${closing ? 'close' : 'open'} that time`, 'error')
    } finally {
      setPending((s) => { const next = new Set(s); next.delete(key); return next })
    }
    try {
      const fresh = (await getMeetingBoard(eventId, dayIdOf)).data
      setBoards((all) => ({ ...all, [dayIdOf]: fresh }))
    } catch {
      // The next refresh catches up.
    }
  }

  const board = (dayId && boards[dayId]) || (first?.day ? boards[first.day.dayId] : null)
  const openTimesOf = useCallback((teacherId: string): OpenTime[] =>
    Object.values(boards).flatMap((b) => (b.columns.find((c) => c.teacherId === teacherId)?.cells || [])
      .filter((c) => c.kind === 'open').map((c) => ({ dayId: b.day!.dayId, start: c.start, end: c.end }))), [boards])

  // ── The search ──
  const q = query.trim().toLowerCase()
  const kidsFound = useMemo(() => studentsMatching(families || [], q), [families, q])
  const cellFound = useCallback((cell: BoardCell) => Boolean(q && cell.booking && (
    cell.booking.studentIds.some((id) => kidsFound.has(id)) || `${cell.booking.family} ${cell.booking.kids}`.toLowerCase().includes(q)
  )), [q, kidsFound])
  // Meetings the search found on each day (a family or parent search; a teacher's name finds columns instead).
  const foundByDay = useMemo(() => {
    const out: Record<string, number> = {}
    if (!q) return out
    for (const b of Object.values(boards)) out[b.day!.dayId] = b.columns.reduce((n, c) => n + c.cells.filter(cellFound).length, 0)
    return out
  }, [boards, q, cellFound])
  const findingFamilies = Object.values(foundByDay).some((n) => n > 0)

  const columns = useMemo(() => {
    if (!board) return []
    if (!q) return board.columns
    return board.columns.filter((c) => c.name.toLowerCase().includes(q) || c.cells.some(cellFound))
  }, [board, q, cellFound])

  const rows = useMemo<FamilyRow[] | null>(() => (families ? familyRows(families, Object.values(boards)) : null), [families, boards])
  const shown = useMemo(() => (rows ? filterFamilyRows(rows, query, show) : []), [rows, query, show])
  const counts = useMemo(() => ({
    all: rows?.length ?? 0,
    booked: rows?.filter((r) => r.meetings.length).length ?? 0,
    unbooked: rows?.filter((r) => !r.meetings.length).length ?? 0,
  }), [rows])

  if (error) return <p className="py-16 text-center text-sm text-slate-500">{error}</p>
  if (!board || !first) return <div className="flex justify-center py-24"><Spinner size="lg" /></div>
  if (!board.day) return <p className="py-16 text-center text-sm text-slate-500">Add a day in Setup first.</p>

  const totalBooked = Object.values(boards).reduce((n, b) => n + b.stats.bookings, 0)
  const totalOpen = Object.values(boards).reduce((n, b) => n + b.columns.reduce((m, c) => m + c.open, 0), 0)
  const breakAt = (t: number) => board.breaks.find((b) => b.start === t)
  const inBreak = (t: number) => board.breaks.some((b) => t > b.start && t < b.end)
  // Every meeting time, plus each everyone-break's start (its own row).
  const rowTimes = [...new Set([...board.times, ...board.breaks.map((b) => b.start)])].sort((a, b) => a - b)
  const dayLabel = (id: string) => dayShort(first.days.find((d) => d.dayId === id)!.date)
  const setView = (v: 'teacher' | 'family') => {
    if (v === 'family') setEditTimes(false)
    filters.setParams({ view: v === 'family' ? 'family' : null })
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Meetings booked" value={totalBooked} />
        <Tile label="Open times left" value={totalOpen} />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div>
            <p className="text-sm text-slate-600">Families who haven’t booked</p>
            <p className="text-2xl font-bold text-slate-900">{rows ? counts.unbooked : '–'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" className="!px-3 !py-1.5" disabled={!rows || !counts.unbooked}
              onClick={() => { setEditTimes(false); filters.setParams({ view: 'family', show: 'unbooked' }) }}>
              See them
            </Button>
            <Button variant="secondary" className="!px-3 !py-1.5" loading={busy} disabled={first.status !== 'open'} onClick={async () => {
              setBusy(true)
              try {
                const res = await sendMeetingsLastCall(eventId)
                notify(res.data.queued ? `Emailing ${res.data.queued} ${res.data.queued === 1 ? 'family' : 'families'}.` : 'Every family has booked.', 'success')
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Could not send', 'error')
              } finally {
                setBusy(false)
              }
            }}><EnvelopeIcon className="h-4 w-4" /> <span className="whitespace-nowrap">Email them</span></Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1" role="tablist" aria-label="View">
          {([['teacher', 'By teacher', TableCellsIcon], ['family', 'By family', UserGroupIcon]] as const).map(([key, label, Icon]) => (
            <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${view === key ? 'bg-cyan-50 font-medium text-cyan-700' : 'text-slate-600 hover:text-slate-800'}`}>
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        <label className="relative">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input aria-label="Find a family, parent or teacher" placeholder="Find a family, parent or teacher" className={`${inputClass} !w-72 !pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" onClick={() => void load()} aria-label="Refresh" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ArrowPathIcon className="h-5 w-5" /></button>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {view === 'teacher' && (
            <Button variant="secondary" aria-pressed={editTimes} onClick={() => setEditTimes((v) => !v)}>
              {editTimes ? <><CheckIcon className="h-4 w-4" /> Done</> : <><ClockIcon className="h-4 w-4" /> Open or close times</>}
            </Button>
          )}
          <Button onClick={() => setBooking({})}><PlusIcon className="h-4 w-4" /> Book for a family</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
      {view === 'teacher' ? (
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
          {first.days.map((d) => {
            const found = foundByDay[d.dayId] ?? 0
            return (
              <button key={d.dayId} type="button" onClick={() => filters.setParams({ day: d.dayId })}
                className={`rounded-lg px-3 py-1.5 text-sm ${d.dayId === board.day!.dayId ? 'bg-cyan-50 font-medium text-cyan-700' : findingFamilies && !found ? 'text-slate-400' : 'text-slate-600'}`}>
                {dayShort(d.date)} · {findingFamilies ? `${found} found` : d.bookings}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1" role="tablist" aria-label="Show">
          {SHOWS.map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={show === s.key} onClick={() => filters.setParams({ show: s.key === 'all' ? null : s.key })}
              className={`rounded-lg px-3 py-1.5 text-sm ${show === s.key ? 'bg-cyan-50 font-medium text-cyan-700' : 'text-slate-600 hover:text-slate-800'}`}>
              {s.label} · {rows ? counts[s.key] : '–'}
            </button>
          ))}
        </div>
      )}
        <Button variant="secondary" className="ml-auto" onClick={() => setSheetOpen(true)}>
          <ArrowDownTrayIcon className="h-4 w-4" /> Download meetings
        </Button>
      </div>

      {view === 'family' ? (
        <FamilyList
          rows={rows}
          shown={shown}
          error={familiesError}
          searching={Boolean(q)}
          show={show}
          onManage={setManaging}
          onBook={(family) => setBooking({ family })}
        />
      ) : (
        <>
          {editTimes && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-cyan-200 bg-cyan-50/70 px-4 py-3 text-sm text-slate-700">
              <ClockIcon className="h-5 w-5 shrink-0 text-cyan-700" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                Click an open time to close it, or a closed time to open it again, for that teacher. Booked times stay put. Families see the change right away, and so does the teacher in My Meetings. Press Done when you’re finished.
              </p>
            </div>
          )}

          {columns.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
              {q ? `No meetings found for “${query.trim()}” on ${dayShort(board.day.date)}.` : `No teachers have times on ${dayShort(board.day.date)}.`}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="grid min-w-max gap-1.5 p-3" style={{ gridTemplateColumns: `64px repeat(${columns.length}, minmax(132px, 1fr))` }}>
                <div />
                {columns.map((c) => (
                  <div key={c.teacherId} className="px-1.5 pb-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{c.name}</p>
                    <p className="truncate text-xs text-slate-500">{[c.teaches, c.hoursLabel].filter(Boolean).join(' · ')}</p>
                    <p className="text-xs text-slate-600">{c.open ? `${c.open} open` : 'Full'}</p>
                  </div>
                ))}
                {rowTimes.map((t) => {
                  if (inBreak(t)) return null
                  const br = breakAt(t)
                  return (
                    <React.Fragment key={t}>
                      <div className="pr-1 pt-3 text-right text-xs font-medium text-slate-500">{timeLabel(t).replace(' ', ' ')}</div>
                      {br ? (
                        <div className="flex h-11 items-center justify-center rounded-lg bg-[repeating-linear-gradient(135deg,#f8fafc_0_10px,#eef2f6_10px_20px)] text-xs text-slate-500" style={{ gridColumn: `2 / span ${columns.length}` }}>
                          Break for everyone{br.label ? ` · ${br.label}` : ''} · {timeLabel(br.start)} – {timeLabel(br.end)}
                        </div>
                      ) : columns.map((c) => {
                        const cell = c.cells.find((x) => x.start === t)
                        if (!cell) return <div key={c.teacherId} />
                        // A family search keeps the meetings it found bright and fades the rest.
                        const faded = findingFamilies && !c.name.toLowerCase().includes(q) && !cellFound(cell) ? 'opacity-35' : ''
                        if (cell.kind === 'booked') {
                          const found = findingFamilies && cellFound(cell)
                          return (
                            <button key={c.teacherId} type="button" onClick={() => setManaging({ dayId: board.day!.dayId, column: c, cell })}
                              className={`h-11 overflow-hidden rounded-lg border px-2 text-left hover:border-cyan-400 ${found ? 'border-cyan-500 bg-cyan-100 ring-1 ring-cyan-500' : 'border-cyan-100 bg-cyan-50'} ${faded}`}>
                              <span className="flex items-center gap-1 truncate text-xs font-semibold text-cyan-900">
                                {cell.booking!.mode === 'phone' && <PhoneIcon className="h-3 w-3 shrink-0" aria-label="Phone call" />}
                                {cell.booking!.family}
                              </span>
                              <span className="block truncate text-[11px] text-cyan-700">{cell.booking!.kids}</span>
                            </button>
                          )
                        }
                        const striped = 'bg-[repeating-linear-gradient(135deg,#f1f5f9_0_8px,#e2e8f0_8px_16px)]'
                        if (editTimes) {
                          const closed = cell.kind === 'closed'
                          const waiting = pending.has(`${board.day!.dayId}|${c.teacherId}|${cell.start}`)
                          return (
                            <button key={c.teacherId} type="button" disabled={waiting} onClick={() => void toggleTime(board.day!.dayId, c, cell)}
                              aria-label={`${closed ? 'Open' : 'Close'} ${timeLabel(cell.start)} for ${c.name}`}
                              className={`group h-11 rounded-lg px-2 text-left text-xs font-medium disabled:opacity-60 ${faded} ${closed
                                ? `${striped} text-slate-600 ring-1 ring-inset ring-transparent hover:ring-cyan-400`
                                : 'border border-dashed border-slate-300 bg-white text-slate-500 hover:border-rose-300 hover:bg-rose-50'}`}>
                              <span className="group-hover:hidden">{closed ? 'Closed' : 'Open'}</span>
                              <span className={`hidden group-hover:inline ${closed ? 'text-cyan-700' : 'text-rose-700'}`}>{closed ? 'Open it' : 'Close it'}</span>
                            </button>
                          )
                        }
                        if (cell.kind === 'closed') {
                          return <div key={c.teacherId} title="Use Open or close times to open it" className={`flex h-11 items-center rounded-lg ${striped} px-2 text-xs font-medium text-slate-600 ${faded}`}>Closed</div>
                        }
                        return (
                          <button key={c.teacherId} type="button" onClick={() => setBooking({ teacherId: c.teacherId, time: { dayId: board.day!.dayId, start: cell.start, end: cell.end } })}
                            className={`h-11 rounded-lg border border-dashed border-slate-300 bg-white px-2 text-left text-xs text-slate-500 hover:border-cyan-400 hover:text-cyan-700 ${faded}`}>
                            Open
                          </button>
                        )
                      })}
                    </React.Fragment>
                  )
                })}
              </div>
            </div>
          )}
          <p className="text-xs text-slate-500">
            {editTimes
              ? 'Booked · Open · Closed. Booked times can’t be closed; move or cancel the meeting first.'
              : `Booked · Open · Closed${board.allowPhone ? ' · the phone icon is a phone call' : ''}. Click a booked time to move, change or cancel it; click an open time to book a family there. The family gets an email either way. To change which times a teacher has open, use Open or close times.`}
          </p>
        </>
      )}

      <ManageModal
        eventId={eventId}
        managing={managing}
        dayLabel={dayLabel}
        openTimes={managing ? openTimesOf(managing.column.teacherId) : []}
        allowPhone={board.allowPhone}
        onClose={() => setManaging(null)}
        onDone={async (m) => { setManaging(null); notify(m, 'success'); await load() }}
        onError={(m) => notify(m, 'error')}
      />
      <DaySheetModal
        eventId={eventId}
        isOpen={sheetOpen}
        days={first.days}
        onClose={() => setSheetOpen(false)}
        onReady={(blob, date) => {
          setSheetOpen(false)
          if (pdf) URL.revokeObjectURL(pdf.url)
          setPdf({
            url: URL.createObjectURL(blob),
            subtitle: date === 'all' ? 'All days' : dayLong(date),
            filename: `Meetings_${date === 'all' ? 'All_days' : date}_All_teachers.pdf`,
          })
        }}
        onError={(m) => notify(m, 'error')}
      />
      <PdfViewerModal
        isOpen={Boolean(pdf)}
        onClose={() => { if (pdf) URL.revokeObjectURL(pdf.url); setPdf(null) }}
        src={pdf?.url ?? null}
        title="Every meeting"
        subtitle={pdf?.subtitle}
        actions={pdf && (
          <a href={pdf.url} download={pdf.filename} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-3.5 text-sm font-medium text-white">
            <ArrowDownTrayIcon className="h-4 w-4" /> Download
          </a>
        )}
      />
      <BookModal
        eventId={eventId}
        preset={booking}
        allColumns={Object.values(boards).flatMap((b) => b.columns)}
        openTimesOf={openTimesOf}
        dayLabel={dayLabel}
        allowPhone={board.allowPhone}
        onClose={() => setBooking(null)}
        onDone={async (m) => { setBooking(null); notify(m, 'success'); await load() }}
        onError={(m) => notify(m, 'error')}
      />
    </div>
  )
}

/** By family: each family's parents and children, and every meeting it has on any day. */
const FamilyList: React.FC<{
  rows: FamilyRow[] | null
  shown: FamilyRow[]
  error: string | null
  searching: boolean
  show: FamilyShow
  onManage: (m: Managing) => void
  onBook: (family: MeetingFamily) => void
}> = ({ rows, shown, error, searching, show, onManage, onBook }) => {
  if (!rows) {
    return error
      ? <p className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">{error}</p>
      : <div className="flex justify-center py-16"><Spinner size="lg" /></div>
  }
  if (!shown.length) {
    return (
      <p className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
        {searching ? 'No families match that search.' : show === 'unbooked' ? 'Every family has booked.' : show === 'booked' ? 'No family has booked yet.' : 'No families have children in these meetings.'}
      </p>
    )
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-4 border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 md:grid">
        <span>Family</span><span>Meetings</span><span className="w-[84px]" />
      </div>
      <ul className="divide-y divide-slate-100">
        {shown.map(({ family, meetings }) => (
          <li key={family.familyKey} className="grid gap-3 px-4 py-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] md:gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{family.label}</p>
              <p className="text-xs text-slate-600">{joinNames(family.children.map((c) => `${c.firstName} (${c.gradeLabel})`))}</p>
              <p className="text-xs text-slate-500">
                {family.guardians.length ? `${family.guardians.length === 1 ? 'Parent' : 'Parents'}: ${joinNames(family.guardians)}` : 'No parent on file'}
              </p>
            </div>
            <div className="min-w-0 space-y-1.5">
              {meetings.length ? meetings.map((m) => (
                <button key={m.cell.booking.bookingId} type="button" onClick={() => onManage({ dayId: m.dayId, column: m.column, cell: m.cell })}
                  className="flex w-full items-center gap-3 rounded-lg border border-cyan-100 bg-cyan-50 px-3 py-1.5 text-left text-sm hover:border-cyan-400">
                  <span className="w-[136px] shrink-0 font-medium tabular-nums text-cyan-900">{dayShort(m.date)}, {timeLabel(m.cell.start)}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-800">{m.column.name}</span>
                  {family.children.length > 1 && <span className="hidden max-w-[40%] truncate text-xs text-cyan-700 lg:inline">{m.cell.booking.kids}</span>}
                  {m.cell.booking.mode === 'phone' && <PhoneIcon className="h-4 w-4 shrink-0 text-cyan-700" aria-label="Phone call" />}
                </button>
              )) : (
                <p className="py-1.5 text-sm text-amber-700">No meetings yet</p>
              )}
            </div>
            <div>
              <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => onBook(family)}><PlusIcon className="h-4 w-4" /> Book</Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Download meetings: one day or all of them, and whether the numbers are printed. */
const DaySheetModal: React.FC<{
  eventId: string
  isOpen: boolean
  days: MeetingBoard['days']
  onClose: () => void
  /** `date` is the day's, or 'all'. */
  onReady: (blob: Blob, date: string) => void
  onError: (message: string) => void
}> = ({ eventId, isOpen, days, onClose, onReady, onError }) => {
  const [dayId, setDayId] = useState('')
  const [phones, setPhones] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (isOpen) setDayId(dayToDownload(days, torontoToday())?.dayId ?? '')
  }, [isOpen, days])
  const total = days.reduce((n, d) => n + d.bookings, 0)
  const day = dayId === 'all' ? { dayId: 'all', date: 'all', bookings: total } : days.find((d) => d.dayId === dayId)
  const make = async () => {
    if (!day) return
    setSaving(true)
    try {
      onReady(await printMeetingsDaySheet(eventId, day.dayId, phones), day.date)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not make the PDF')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" ariaLabel="Download meetings">
      <ModalHeader title="Download meetings" subtitle="Every meeting on one day, or on all of them, in one PDF." icon={ArrowDownTrayIcon} />
      <ModalBody>
        <Field label="Day" htmlFor="sheet-day">
          <select id="sheet-day" className={selectClass} value={dayId} onChange={(e) => setDayId(e.target.value)}>
            {days.length > 1 && <option value="all">All days · {total} {total === 1 ? 'meeting' : 'meetings'}</option>}
            {days.map((d) => <option key={d.dayId} value={d.dayId}>{dayLong(d.date)} · {d.bookings} {d.bookings === 1 ? 'meeting' : 'meetings'}</option>)}
          </select>
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 px-4 py-3">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-cyan-600" checked={phones} onChange={(e) => setPhones(e.target.checked)} />
          <span>
            <span className="block text-sm font-medium text-slate-900">Phone numbers</span>
            <span className="block text-xs text-slate-500">Each family’s number, and the number for every phone call. Leave it off for a sheet that sits at the front desk.</span>
          </span>
        </label>
        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <p className="font-medium text-slate-800">What’s in it</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Every family, A to Z, with each meeting’s time, teacher and room. For the front desk.</li>
            <li>Then each teacher’s schedule on a page of its own, to print and hand out.</li>
            <li>All days: each day in turn, every day starting on a new page.</li>
          </ul>
          <p className="mt-2 text-xs text-slate-500">Teachers print their own day, with each family’s number and Student summaries, from My Meetings.</p>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!day || day.bookings === 0} loading={saving} onClick={() => void make()}>
          <ArrowDownTrayIcon className="h-4 w-4" /> Make the PDF
        </Button>
      </ModalFooter>
    </Modal>
  )
}

const Tile: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
    <p className="text-sm text-slate-600">{label}</p>
    <p className="text-2xl font-bold text-slate-900">{value}</p>
  </div>
)

const timeKey = (t: OpenTime) => `${t.dayId}|${t.start}`

const ManageModal: React.FC<{
  eventId: string
  managing: Managing | null
  dayLabel: (dayId: string) => string
  openTimes: OpenTime[]
  allowPhone: boolean
  onClose: () => void
  onDone: (message: string) => void
  onError: (message: string) => void
}> = ({ eventId, managing, dayLabel, openTimes, allowPhone, onClose, onDone, onError }) => {
  const [to, setTo] = useState('')
  const [how, setHow] = useState<HowChoice>({ mode: 'in_person', phone: '' })
  const [saving, setSaving] = useState<string | null>(null)
  const b = managing?.cell.booking
  useEffect(() => {
    setTo('')
    setHow({ mode: b?.mode ?? 'in_person', phone: b?.phone ?? '' })
  }, [managing, b])
  const switched = b ? howChanged(b, how) : false
  const run = async (kind: 'save' | 'cancel') => {
    if (!b) return
    setSaving(kind)
    try {
      if (kind === 'save') {
        const [dayId, start] = to.split('|')
        await officeChangeMeeting(eventId, b.bookingId, {
          ...(to ? { dayId, startMin: Number(start) } : {}),
          ...(switched ? howBody(how) : {}),
        })
        onDone(to ? 'Moved. The family is getting an email.' : 'Changed. The family is getting an email.')
      } else {
        await officeCancelMeeting(eventId, b.bookingId)
        onDone('Cancelled. The family is getting an email.')
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not change the meeting')
    } finally {
      setSaving(null)
    }
  }
  return (
    <Modal isOpen={Boolean(managing)} onClose={onClose} size="md" ariaLabel="Booked meeting">
      {managing && b && (
        <>
          <ModalHeader title={`${b.family} family`} subtitle={`${managing.column.name} · ${dayLabel(managing.dayId)}, ${timeLabel(managing.cell.start)}`} icon={UserGroupIcon} />
          <ModalBody>
            <RecordFacts facts={[
              { label: 'Children', value: b.kids },
              { label: b.mode === 'phone' ? 'How' : 'Room', value: placeLabel(b) || '–' },
              { label: 'Booked by', value: b.byOffice ? 'The office' : 'The family' },
            ]} />
            {(allowPhone || b.mode === 'phone') && (
              <HowPicker value={how} onChange={setHow} teacherName={managing.column.name} room={b.room} tone="cyan" forOffice />
            )}
            <Field label="Move to" htmlFor="move-to" hint="Another of this teacher's open times.">
              <select id="move-to" className={selectClass} value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">{switched ? 'Keep this time' : 'Choose a time…'}</option>
                {openTimes.map((t) => <option key={timeKey(t)} value={timeKey(t)}>{dayLabel(t.dayId)}, {timeLabel(t.start)}</option>)}
              </select>
            </Field>
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" className="mr-auto !border-rose-200 !text-rose-700" loading={saving === 'cancel'} onClick={() => void run('cancel')}>Cancel meeting</Button>
            <Button variant="secondary" onClick={onClose}>Close</Button>
            <Button disabled={(!to && !switched) || !howReady(how)} loading={saving === 'save'} onClick={() => void run('save')}>{to || !switched ? 'Move' : 'Save'}</Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}

const BookModal: React.FC<{
  eventId: string
  preset: BookingPreset | null
  allColumns: BoardColumn[]
  openTimesOf: (teacherId: string) => OpenTime[]
  dayLabel: (dayId: string) => string
  allowPhone: boolean
  onClose: () => void
  onDone: (message: string) => void
  onError: (message: string) => void
}> = ({ eventId, preset, allColumns, openTimesOf, dayLabel, allowPhone, onClose, onDone, onError }) => {
  const [q, setQ] = useState('')
  const [families, setFamilies] = useState<MeetingFamily[]>([])
  const [family, setFamily] = useState<MeetingFamily | null>(null)
  const [teacherId, setTeacherId] = useState('')
  const [kids, setKids] = useState<Set<string>>(new Set())
  const [time, setTime] = useState('')
  const [how, setHow] = useState<HowChoice>({ mode: 'in_person', phone: '' })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!preset) return
    // From a family's row (By family) the family comes chosen.
    setQ(''); setFamily(preset.family ?? null); setKids(new Set()); setHow({ mode: 'in_person', phone: preset.family?.phone ?? '' })
    setTeacherId(preset.teacherId || '')
    setTime(preset.time ? timeKey(preset.time) : '')
  }, [preset])

  useEffect(() => {
    if (!preset || preset.family) return
    const handle = setTimeout(() => {
      searchMeetingFamilies(eventId, q).then((r) => setFamilies(r.data)).catch(() => setFamilies([]))
    }, 250)
    return () => clearTimeout(handle)
  }, [q, eventId, preset])

  const teacherChoices = family ? family.teachers : []
  const chosen = teacherChoices.find((t) => t.teacherId === teacherId)
  useEffect(() => {
    if (chosen) setKids(new Set(chosen.studentIds.filter((id) => !chosen.bookedStudentIds.includes(id))))
  }, [chosen])
  const name = (id: string) => allColumns.find((c) => c.teacherId === id)?.name || family?.teachers.find((t) => t.teacherId === id)?.name || 'Teacher'

  const save = async () => {
    if (!family || !teacherId || !time) return
    const [dayId, start] = time.split('|')
    setSaving(true)
    try {
      await officeBookMeeting(eventId, { teacherId, dayId, startMin: Number(start), studentIds: [...kids], ...howBody(how) })
      onDone(`Booked for the ${family.label}. They're getting an email.`)
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not book')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={Boolean(preset)} onClose={onClose} size="lg" ariaLabel="Book for a family">
      <ModalHeader title="Book for a family" subtitle={preset?.teacherId ? `${name(preset.teacherId)}${preset.time ? ` · ${dayLabel(preset.time.dayId)}, ${timeLabel(preset.time.start)}` : ''}` : preset?.family ? preset.family.label : 'A family who phoned or came to the office.'} icon={UserGroupIcon} />
      <ModalBody>
        <FormSection label="Family">
          {family ? (
            <div className="flex items-center justify-between rounded-xl border border-cyan-200 bg-cyan-50/60 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">{family.label}</p>
                <p className="text-xs text-slate-500">{joinNames(family.children.map((c) => `${c.firstName} (${c.gradeLabel})`))}{family.guardians.length ? ` · ${joinNames(family.guardians)}` : ''}</p>
              </div>
              <button type="button" className="text-sm font-medium text-cyan-700" onClick={() => setFamily(null)}>Change</button>
            </div>
          ) : (
            <>
              <input autoFocus aria-label="Search families" placeholder="Search a child or parent" className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} />
              <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {families.filter((f) => !preset?.teacherId || f.teachers.some((t) => t.teacherId === preset.teacherId)).map((f) => (
                  <li key={f.familyKey}>
                    <button type="button" onClick={() => { setFamily(f); setHow((h) => ({ ...h, phone: f.phone ?? '' })); if (!preset?.teacherId) setTeacherId('') }} className="w-full px-4 py-2.5 text-left hover:bg-slate-50">
                      <span className="block text-sm font-medium text-slate-900">{f.label}</span>
                      <span className="block text-xs text-slate-500">{joinNames(f.children.map((c) => `${c.firstName} (${c.gradeLabel})`))} · {f.bookings} booked</span>
                    </button>
                  </li>
                ))}
                {families.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-400">No families found</li>}
              </ul>
            </>
          )}
        </FormSection>
        {family && (
          <FormSection label="Meeting">
            <Field label="Teacher" htmlFor="book-teacher">
              <select id="book-teacher" className={selectClass} value={teacherId} onChange={(e) => { setTeacherId(e.target.value); setTime('') }}>
                <option value="">Choose a teacher…</option>
                {teacherChoices.map((t) => (
                  <option key={t.teacherId} value={t.teacherId} disabled={t.bookedStudentIds.length === t.studentIds.length}>
                    {t.name}{t.bookedStudentIds.length === t.studentIds.length ? ' · booked' : ''}
                  </option>
                ))}
              </select>
            </Field>
            {chosen && chosen.studentIds.length > 1 && (
              <div className="space-y-1">
                {chosen.studentIds.map((id) => (
                  <label key={id} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" className="h-4 w-4 accent-cyan-600" disabled={chosen.bookedStudentIds.includes(id)} checked={kids.has(id)}
                      onChange={() => setKids((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })} />
                    {family.children.find((c) => c.studentId === id)?.firstName}{chosen.bookedStudentIds.includes(id) ? ' (already booked)' : ''}
                  </label>
                ))}
              </div>
            )}
            {teacherId && (
              <Field label="Time" htmlFor="book-time">
                <select id="book-time" className={selectClass} value={time} onChange={(e) => setTime(e.target.value)}>
                  <option value="">Choose a time…</option>
                  {openTimesOf(teacherId).map((t) => <option key={timeKey(t)} value={timeKey(t)}>{dayLabel(t.dayId)}, {timeLabel(t.start)}</option>)}
                </select>
              </Field>
            )}
            {teacherId && allowPhone && (
              <HowPicker value={how} onChange={setHow} teacherName={name(teacherId)} tone="cyan" forOffice />
            )}
          </FormSection>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={!family || !teacherId || !time || kids.size === 0 || !howReady(how)} loading={saving} onClick={() => void save()}>Book</Button>
      </ModalFooter>
    </Modal>
  )
}

export default BoardTab

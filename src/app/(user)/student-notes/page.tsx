'use client'

// Notes and incidents: everything this person may read about students, newest
// day first. The office sees all of it; a teacher, what they wrote and what
// their students' teachers can see. The filters and the open one (?note=) are
// in the URL; an email to the office opens one by it.

import { Suspense, useEffect, useMemo, useState } from 'react'
import { ArrowDownTrayIcon, Cog6ToothIcon, ExclamationTriangleIcon, PencilSquareIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import SearchField from '@/components/shared/SearchField'
import Segmented from '@/components/shared/Segmented'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import NoteRow from '@/components/studentNotes/NoteRow'
import type { NoteStart } from '@/components/studentNotes/NoteFormModal'
import NotesDesk, { useNotesSetup } from '@/components/studentNotes/NotesDesk'
import EmptyState from '@/components/ui/EmptyState'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { isDayKey } from '@/lib/attendanceRoll'
import { downloadNotes, listNotes } from '@/services/studentNotesService'
import type { NoteFilters, NotePage } from '@/services/types/studentNotes'
import { useNotificationStore } from '@/store/useNotificationStore'

const VIEWS = [{ id: 'all', label: 'All' }, { id: 'note', label: 'Notes' }, { id: 'incident', label: 'Incidents' }] as const
type View = (typeof VIEWS)[number]['id']
const dateInput = 'h-10 cursor-pointer rounded-lg border border-transparent bg-fill px-3 text-sm text-slate-900 focus:border-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent/30 lg:h-9'
const filterTrigger = 'h-10 rounded-lg bg-fill px-3 text-slate-700 focus:ring-accent lg:h-9'

function NotesContent() {
  const filters = useFilterParams({ transient: ['page', 'note'] })
  const { get, setParams } = filters
  const notify = useNotificationStore((s) => s.showNotification)
  const grades = useSchoolGrades().options
  const { setup, failed: setupFailed, reload: reloadSetup } = useNotesSetup()

  const kind = (get('kind') || 'all') as View
  const [search, setSearch] = useDebouncedParam(filters, 'q')
  const [status, typeId, grade, from, to, q] = [get('status'), get('type'), get('grade'), get('from'), get('to'), get('q')]
  const page = Math.max(1, Number(get('page')) || 1)
  const query = useMemo<NoteFilters>(
    () => ({ kind: kind === 'all' ? '' : kind, status: kind === 'note' ? '' : status, typeId: kind === 'note' ? '' : typeId, grade, from: isDayKey(from) ? from : '', to: isDayKey(to) ? to : '', q }),
    [kind, status, typeId, grade, from, to, q],
  )
  const set = (patch: Record<string, string | null>) => setParams({ ...patch, page: null })
  const narrowed = Object.values(query).some(Boolean)

  // The list on screen belongs to the query it was asked with; a late answer to an older one is dropped.
  const [answer, setAnswer] = useState<{ key: string; list: NotePage | null } | null>(null)
  const [round, setRound] = useState(0)
  const reload = () => setRound((n) => n + 1)
  const key = JSON.stringify([query, page])
  useEffect(() => {
    let cancelled = false
    listNotes(query, page).then(
      (list) => !cancelled && setAnswer({ key, list }),
      () => !cancelled && setAnswer((a) => (a?.key === key && a.list ? a : { key, list: null })),
    )
    return () => {
      cancelled = true
    }
  }, [query, page, key, round])
  const loading = answer?.key !== key
  const list = answer?.list ?? null
  const pages = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1

  // The last record of the last page was removed, or an old link names a page that is gone.
  const past = !loading && list !== null && page > pages
  useEffect(() => {
    if (past) setParams({ page: pages > 1 ? String(pages) : null })
  }, [past, pages, setParams])

  const [start, setStart] = useState<NoteStart | null>(null)
  const [settings, setSettings] = useState(false)
  const [exporting, setExporting] = useState(false)
  const exportCsv = async () => {
    setExporting(true)
    try {
      await downloadNotes(query)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'The list could not be exported.', 'error')
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Notes and incidents"
        actions={(
          <>
            {setup?.canSetUp && <button type="button" onClick={() => setSettings(true)} className={headerButton}><Cog6ToothIcon className="h-4 w-4" aria-hidden /> Settings</button>}
            {setup?.manages && (
              <button type="button" onClick={() => void exportCsv()} disabled={exporting || !list?.total} className={headerButton}>
                <ArrowDownTrayIcon className="h-4 w-4" aria-hidden /> {exporting ? 'Exporting…' : 'Export CSV'}
              </button>
            )}
          </>
        )}
        primary={(
          <>
            <button type="button" disabled={!setup} onClick={() => setStart({ kind: 'note' })} className={headerButton}>Write a note</button>
            <button type="button" disabled={!setup} onClick={() => setStart({ kind: 'incident' })} className={headerPrimary}>Report an incident</button>
          </>
        )}
      />
      <div className={PAGE_BODY}>
        <p className={PAGE_LEAD}>
          {!setup ? 'What staff wrote down about students.' : setup.manages ? 'Everything staff wrote down about students. Families never see it, only the words somebody writes for them.' : 'What you wrote, and what the teachers of your students can see. Families never see it, only the words somebody writes for them.'}
        </p>
        {setupFailed && !setup && (
          <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900" role="status">
            Writing isn&apos;t possible right now.{' '}
            <button type="button" onClick={reloadSetup} className="cursor-pointer rounded font-medium underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">Try again</button>
          </p>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Segmented label="What to show" options={VIEWS} value={kind} onChange={(id) => set({ kind: id === 'all' ? null : id })} />
          {kind !== 'note' && (
            <>
              <SearchableSelect value={status} onChange={(v) => set({ status: v })} allLabel="Open and closed" ariaLabel="Open or closed" options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} triggerClassName={filterTrigger} className="w-40" />
              <SearchableSelect value={typeId} onChange={(v) => set({ type: v })} allLabel="Every kind" ariaLabel="Kind of incident" options={(setup?.types ?? []).map((t) => ({ value: t.typeId, label: t.retired ? `${t.label} (retired)` : t.label }))} triggerClassName={filterTrigger} className="w-44" />
            </>
          )}
          <SearchableSelect value={grade} onChange={(v) => set({ grade: v })} allLabel="All grades" ariaLabel="Grade" options={grades.map((g) => ({ value: String(g.value), label: `Grade ${g.label}` }))} triggerClassName={filterTrigger} className="w-36" />
          <span className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1.5 text-sm text-slate-600">From <input type="date" value={query.from} max={query.to || undefined} onChange={(e) => set({ from: e.target.value || null })} className={dateInput} /></label>
            <label className="flex items-center gap-1.5 text-sm text-slate-600">to <input type="date" value={query.to} min={query.from || undefined} onChange={(e) => set({ to: e.target.value || null })} className={dateInput} /></label>
          </span>
          <SearchField label="Search a name or words" value={search} onChange={setSearch} className="w-full sm:w-60" />
        </div>

        {(!list && loading) || past ? (
          <div className="flex justify-center py-16"><Spinner size="lg" /></div>
        ) : !list ? (
          <EmptyState icon={ExclamationTriangleIcon} iconClassName="text-rose-400" title="The notes couldn't be loaded" description="Check your connection and try again." action={<button type="button" onClick={reload} className={headerButton}>Try again</button>} />
        ) : list.notes.length === 0 ? (
          <EmptyState
            icon={PencilSquareIcon}
            title={narrowed ? 'Nothing matches' : 'Nothing written yet'}
            description={narrowed ? undefined : 'Write a note to remember something about a student, or report an incident when something happened.'}
            action={narrowed ? <button type="button" onClick={() => { setSearch(''); set({ kind: null, status: null, type: null, grade: null, from: null, to: null, q: null }) }} className={headerButton}>Clear filters</button> : undefined}
          />
        ) : (
          <div className={loading ? 'opacity-60 transition-opacity' : ''}>
            <p className="mb-1 text-sm text-slate-500" role="status">{list.total === 1 ? '1 record' : `${list.total.toLocaleString()} records`}</p>
            <ul className="border-t border-line">{list.notes.map((n) => <NoteRow key={n.noteId} note={n} onOpen={(x) => setParams({ note: x.noteId })} />)}</ul>
            {pages > 1 && (
              <nav aria-label="Pages" className="mt-4 flex items-center gap-3 text-sm text-slate-600">
                <button type="button" disabled={page <= 1} onClick={() => setParams({ page: page > 2 ? String(page - 1) : null })} className={headerButton}>Newer</button>
                Page {page} of {pages}
                <button type="button" disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) })} className={headerButton}>Older</button>
              </nav>
            )}
          </div>
        )}
      </div>
      <NotesDesk
        setup={setup}
        start={start}
        onStart={setStart}
        openId={get('note') || null}
        onOpen={(noteId) => setParams({ note: noteId })}
        known={list?.notes ?? []}
        settingsOpen={settings}
        onSettingsClose={() => setSettings(false)}
        onSetupChanged={reloadSetup}
        onChanged={reload}
      />
    </>
  )
}

export default function StudentNotesPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <Suspense fallback={null}>
          <NotesContent />
        </Suspense>
      </main>
    </>
  )
}

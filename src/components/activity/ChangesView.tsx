'use client'
// Activity log → Changes: one line per change, with what it was and is now.

import { useState } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import Avatar from '@/components/avatar/Avatar'
import FilterChips from '@/components/shared/FilterChips'
import SearchField from '@/components/shared/SearchField'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { useLoad } from '@/hooks/useLoad'
import { usePages } from '@/hooks/usePages'
import { timeWords } from '@/lib/absenceReports'
import { ACTIVITY_LEAD, ACTIVITY_SINCE, SHOWN_AT_ONCE, changesLabel, changesLeftOut, valueWords, type ActivityChange, type ActivityEntry } from '@/lib/activityLog'
import { isDayKey } from '@/lib/attendanceRoll'
import { getActivity, getActivityFilters } from '@/services/activityService'
import { PAGE_LEAD } from '@/components/shell/PageHeader'
import PagedDays from './PagedDays'

const field =
  'h-10 w-full min-w-0 cursor-pointer rounded-lg border border-transparent bg-fill px-3 text-sm text-slate-900 focus:border-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-accent/30 lg:h-9'

const Change = ({ change: c }: { change: ActivityChange }) => (
  <li className="grid gap-x-4 py-1 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
    <span className="break-words text-slate-600">{c.label}</span>
    {c.changed ? (
      <span className="text-slate-500">Changed</span>
    ) : (
      <span className="min-w-0 break-words">
        <span className={c.before === null ? 'text-slate-500' : 'text-slate-700'}>{valueWords(c.before)}</span>
        <span aria-hidden className="text-slate-500"> → </span>
        <span className="sr-only"> to </span>
        <span className={c.after === null ? 'text-slate-500' : 'font-medium text-slate-900'}>{valueWords(c.after)}</span>
      </span>
    )}
  </li>
)

function Entry({ entry }: { entry: ActivityEntry }) {
  const [open, setOpen] = useState(false)
  const few = entry.changeCount <= SHOWN_AT_ONCE
  const leftOut = changesLeftOut(entry)
  return (
    <div className="flex gap-3">
      <Avatar name={entry.person.name} avatar={entry.person.avatar} photoUrl={entry.person.photoUrl} size={32} neutral={!entry.person.userId} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="break-words text-slate-900">
          {entry.summary}
          {entry.about && <span className="text-slate-600"> · {entry.about}</span>}
        </p>
        <p className="text-sm text-slate-500">
          {entry.person.name} · {timeWords(entry.time)} · {entry.kindLabel}
          {entry.throughMuley && <span className="text-violet-700"> · Saved through Muley</span>}
        </p>
        {!few && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="-ml-2 inline-flex h-10 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-8"
          >
            {changesLabel(entry, open)}
            <ChevronDownIcon className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden />
          </button>
        )}
        {entry.changeCount > 0 && (few || open) && (
          <>
            <ul className="mt-1 max-w-2xl">{entry.changes.map((c, i) => <Change key={i} change={c} />)}</ul>
            {leftOut > 0 && <p className="text-sm text-slate-500">and {leftOut} more</p>}
          </>
        )}
      </div>
    </div>
  )
}

export default function ChangesView() {
  const filters = useFilterParams()
  const { get, setParams } = filters
  const [search, setSearch] = useDebouncedParam(filters, 'q')
  const day = (key: string) => (isDayKey(get(key)) ? get(key) : '')
  const asked = { kind: get('kind'), person: get('person'), from: day('from'), to: day('to'), q: get('q').trim() }
  const list = usePages(JSON.stringify(asked), (before) => getActivity(asked, before))
  const choices = useLoad('filters', getActivityFilters).data
  const narrowed = Object.values(asked).some(Boolean)

  return (
    <>
      <p className={PAGE_LEAD}>{ACTIVITY_LEAD}</p>
      <FilterChips
        label="Kind of change"
        options={[{ value: '', label: 'All' }, ...(choices?.kinds ?? []).map((k) => ({ value: k.key, label: k.label }))]}
        value={asked.kind}
        onChange={(kind) => setParams({ kind })}
        className="mb-4"
      />
      <div className="mb-6 grid grid-cols-2 items-end gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_10rem_10rem]">
        <SearchField label="Search a name or a class" value={search} onChange={setSearch} maxLength={100} className="col-span-2 lg:col-span-1" />
        <SearchableSelect
          value={asked.person}
          onChange={(person) => setParams({ person })}
          allLabel="Changed by anyone"
          ariaLabel="Changed by"
          options={(choices?.people ?? []).map((p) => ({ value: p.userId, label: p.name }))}
          triggerClassName={field}
          className="col-span-2 lg:col-span-1"
        />
        <label className="text-sm text-slate-500">
          From
          <input type="date" value={asked.from} max={asked.to || undefined} onChange={(e) => setParams({ from: e.target.value })} className={`${field} mt-1`} />
        </label>
        <label className="text-sm text-slate-500">
          To
          <input type="date" value={asked.to} min={asked.from || undefined} onChange={(e) => setParams({ to: e.target.value })} className={`${field} mt-1`} />
        </label>
      </div>
      {narrowed && (
        <button type="button" onClick={() => setParams({ kind: null, person: null, from: null, to: null, q: null })} className="mb-4 cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Clear filters
        </button>
      )}
      <PagedDays
        list={list}
        row={(entry) => <Entry entry={entry} />}
        failure="The activity log couldn’t be loaded"
        empty={narrowed ? { title: 'Nothing matches', description: 'Try other filters or a longer range of days.' } : { title: 'Nothing here yet', description: 'When somebody changes a mark, a student or a setting, it shows here.' }}
        end={narrowed ? undefined : ACTIVITY_SINCE}
      />
    </>
  )
}

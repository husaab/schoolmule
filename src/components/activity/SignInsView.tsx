'use client'
// Activity log → Sign-ins: who signed in, on what, and tries that failed.

import Avatar from '@/components/avatar/Avatar'
import FilterChips, { chipClass } from '@/components/shared/FilterChips'
import SearchField from '@/components/shared/SearchField'
import { PAGE_LEAD } from '@/components/shell/PageHeader'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { usePages } from '@/hooks/usePages'
import { timeWords } from '@/lib/absenceReports'
import { SIGN_INS_LEAD, SIGN_IN_WHO, type SignInRecord } from '@/lib/activityLog'
import { getActivitySignIns } from '@/services/activityService'
import PagedDays from './PagedDays'

const SignIn = ({ record: r }: { record: SignInRecord }) => (
  <div className="flex items-center gap-3">
    <Avatar name={r.person.name} avatar={r.person.avatar} photoUrl={r.person.photoUrl} size={32} student={r.role === 'Student'} />
    <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-4">
      <p className="min-w-0 break-words text-slate-900">
        {r.person.name} <span className="text-sm text-slate-500">· {r.role}</span>
      </p>
      <p className="min-w-0 break-words text-sm">
        <span className={r.ok ? 'text-slate-700' : 'font-medium text-rose-700'}>{r.outcome}</span>
        {r.device && <span className="text-slate-500"> · {r.device}</span>}
      </p>
    </div>
    <p className="shrink-0 text-sm tabular-nums text-slate-500">{timeWords(r.time)}</p>
  </div>
)

export default function SignInsView() {
  const filters = useFilterParams()
  const { get, setParams } = filters
  const [search, setSearch] = useDebouncedParam(filters, 'name')
  const asked = { who: SIGN_IN_WHO.some((w) => w.value === get('who')) ? get('who') : '', failed: get('failed') === '1', q: get('name').trim() }
  const list = usePages(JSON.stringify(asked), (before) => getActivitySignIns(asked, before))
  const narrowed = Boolean(asked.who || asked.failed || asked.q)

  return (
    <>
      <p className={PAGE_LEAD}>{SIGN_INS_LEAD}</p>
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        <FilterChips label="Who" options={SIGN_IN_WHO} value={asked.who} onChange={(who) => setParams({ who })} />
        <button type="button" aria-pressed={asked.failed} onClick={() => setParams({ failed: asked.failed ? null : '1' })} className={chipClass(asked.failed)}>
          Didn’t work
        </button>
        <SearchField label="Search a name" value={search} onChange={setSearch} maxLength={100} className="w-full sm:ml-auto sm:w-60" />
      </div>
      <PagedDays
        list={list}
        row={(record) => <SignIn record={record} />}
        failure="The sign-ins couldn’t be loaded"
        empty={narrowed ? { title: 'Nothing matches', description: 'Try another name, or show everyone.' } : { title: 'Nobody has signed in yet', description: 'Each sign-in shows here.' }}
      />
    </>
  )
}

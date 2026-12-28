// src/app/(user)/observe/app-users/page.tsx
'use client'
// Who uses the iPhone and Android app, on which version, and how much of each
// school has moved to it. Downloads themselves are only in the two stores.
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowTopRightOnSquareIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useObserveQuery } from '@/hooks/useObserveQuery'
import { getAppUsers } from '@/services/observeService'
import type { AppPerson } from '@/services/types/observe'
import {
  APP_STORE_CONSOLE_URL, APP_USAGE_SINCE, PLAY_CONSOLE_URL, appSchools, appTotals, appVersions,
  filterAppPeople, platformLabel, reachBySchool, roleLabel, versionLabel,
} from '@/lib/observeAppUsers'
import BarList from '@/components/observe/BarList'
import DataTable, { Column } from '@/components/observe/DataTable'
import Panel from '@/components/observe/Panel'
import StateBlock from '@/components/observe/StateBlock'
import Tile from '@/components/observe/Tile'
import { RolePill, SchoolPill } from '@/components/observe/pills'
import { fmtDateTime, fmtNum, timeAgo } from '@/components/observe/format'

const control = 'rounded-xl border border-white/[0.06] bg-white/[0.04] px-3 py-1.5 text-sm text-slate-200 placeholder:text-slate-500 focus:border-cyan-400/40 focus:outline-none'
const storeLink = 'inline-flex items-center gap-1 text-slate-300 underline underline-offset-4 hover:text-white'
const time = (iso: string) => new Date(iso).getTime()

const columns: Column<AppPerson>[] = [
  { key: 'name', header: 'Person', sortValue: (p) => p.name, render: (p) => (
    <div className="min-w-0">
      <p className="truncate text-slate-100">{p.name}</p>
      <p className="truncate text-[11px] text-slate-500">{p.email}</p>
    </div>
  ) },
  { key: 'role', header: 'Role', sortValue: (p) => p.role, render: (p) => <RolePill role={p.role} /> },
  { key: 'last', header: 'Last used', sortValue: (p) => time(p.lastUsedAt), render: (p) => <span className="whitespace-nowrap tabular-nums text-slate-300" title={fmtDateTime(p.lastUsedAt)}>{timeAgo(p.lastUsedAt)}</span> },
  { key: 'device', header: 'Device', sortValue: (p) => p.devices[0].platform, render: (p) => (
    <div className="space-y-0.5 whitespace-nowrap text-slate-300">{p.devices.map((d) => <p key={d.platform}>{platformLabel(d.platform)}</p>)}</div>
  ) },
  { key: 'version', header: 'App version', sortValue: (p) => p.devices[0].version, render: (p) => (
    <div className="space-y-0.5 whitespace-nowrap">{p.devices.map((d) => <p key={d.platform} className={d.version ? 'font-mono tabular-nums text-slate-200' : 'text-slate-500'}>{versionLabel(d)}</p>)}</div>
  ) },
  { key: 'notifications', header: 'Notifications', sortValue: (p) => (p.devices.some((d) => d.notifications) ? 1 : 0), render: (p) => (
    <div className="space-y-0.5">{p.devices.map((d) => <p key={d.platform} className={d.notifications ? 'text-emerald-300' : 'text-slate-500'}>{d.notifications ? 'On' : 'Off'}</p>)}</div>
  ) },
  { key: 'school', header: 'School', sortValue: (p) => p.school, render: (p) => <SchoolPill school={p.school} /> },
  { key: 'first', header: 'First used', sortValue: (p) => time(p.firstUsedAt), render: (p) => <span className="whitespace-nowrap tabular-nums text-slate-400">{fmtDateTime(p.firstUsedAt)}</span> },
]

export default function AppUsersPage() {
  const router = useRouter()
  const { data, error, loading, refetch, window } = useObserveQuery(getAppUsers)
  const [q, setQ] = useState('')
  const [school, setSchool] = useState('')
  const [role, setRole] = useState('')

  const people = useMemo(() => filterAppPeople(data?.people ?? [], { school }), [data, school])
  const rows = useMemo(() => filterAppPeople(people, { q, role }), [people, q, role])

  if (error && !data) return <StateBlock kind="error" message={error} onRetry={refetch} />

  const waiting = loading && !data
  const totals = appTotals(people, data?.window.from ?? new Date().toISOString())
  const roles = [...new Set(people.map((p) => p.role))].sort()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select aria-label="School" value={school} onChange={(e) => setSchool(e.target.value)} className={`${control} cursor-pointer`}>
          <option value="">All schools</option>
          {appSchools(data?.people ?? [], data?.reach ?? []).map((s) => <option key={s.school} value={s.school}>{s.name}</option>)}
        </select>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          Download counts are in the stores:
          <a href={APP_STORE_CONSOLE_URL} target="_blank" rel="noreferrer" className={storeLink}>App Store Connect <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" /></a>
          <a href={PLAY_CONSOLE_URL} target="_blank" rel="noreferrer" className={storeLink}>Google Play Console <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" /></a>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="People on the app" value={fmtNum(totals.people)} sub={`${totals.notifications} with notifications on`} loading={waiting} />
        <Tile label={`Used in the last ${window}`} value={fmtNum(totals.recent)} loading={waiting} />
        <Tile label="iPhone / iPad" value={fmtNum(totals.ios)} loading={waiting} />
        <Tile label="Android" value={fmtNum(totals.android)} loading={waiting} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="App or website" subtitle={`Of everyone who used SchoolMule in the last ${data?.reachDays ?? 30} days, how many used the app`}>
          {waiting ? <StateBlock kind="loading" /> : (
            <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {reachBySchool(data?.reach ?? [], school).map((s) => (
                <div key={s.school}>
                  <h3 className="mb-2 text-sm font-medium text-slate-200">{s.name}</h3>
                  <ul className="space-y-2">
                    {s.rows.map((r) => (
                      <li key={r.role}>
                        <div className="flex justify-between gap-3 text-xs">
                          <span className="text-slate-400">{roleLabel(r.role)}</span>
                          <span className="tabular-nums text-slate-300">{r.onApp} of {r.active}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.05]" aria-hidden="true">
                          <div className="h-full rounded-full bg-cyan-400 transition-[width] duration-500" style={{ width: `${(r.onApp / r.active) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="App versions" subtitle="What each person was last on">
          {waiting ? <StateBlock kind="loading" /> : people.length === 0 ? <StateBlock kind="empty" message="No one has used the app yet" /> : (
            <BarList items={appVersions(people).map((v) => ({ key: v.key, label: v.label, value: v.count }))} />
          )}
        </Panel>
      </div>

      <Panel
        title="People"
        subtitle={`Everyone who has signed in on the app since ${APP_USAGE_SINCE}. Someone who installed it and never signed in isn't here.`}
      >
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className={`${control} cursor-pointer`}>
            <option value="">All roles</option>
            {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
          </select>
          <label className="relative">
            <span className="sr-only">Search by name or email</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" className={`${control} w-44 pl-8`} />
          </label>
        </div>
        {waiting ? <StateBlock kind="loading" /> : (
          <DataTable columns={columns} rows={rows} rowKey={(p) => p.id} onRowClick={(p) => router.push(`/observe/users/${p.id}`)} initialSort={{ key: 'last', dir: 'desc' }} empty={people.length === 0 ? 'No one has used the app yet' : 'No one matches'} />
        )}
      </Panel>
    </div>
  )
}

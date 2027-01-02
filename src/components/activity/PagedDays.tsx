'use client'
// The body both halves of the Activity log share: loading, a failure, nothing
// found, the rows under their days, and Show older.

import type { ReactNode } from 'react'
import { ExclamationTriangleIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import PageSection from '@/components/shell/PageSection'
import { headerButton } from '@/components/shell/PageHeader'
import EmptyState from '@/components/ui/EmptyState'
import { byDay, dayHeading } from '@/lib/activityLog'
import { dayKey } from '@/lib/attendanceRoll'
import type { usePages } from '@/hooks/usePages'

interface PagedDaysProps<T> {
  list: ReturnType<typeof usePages<T>>
  row: (row: T) => ReactNode
  failure: string
  empty: { title: string; description: string }
  /** Under the last row, once there is nothing older. */
  end?: string
}

export default function PagedDays<T extends { id: string; day: string }>({ list, row, failure, empty, end }: PagedDaysProps<T>) {
  const today = dayKey(new Date())
  const rows = list.rows ?? list.previous
  if (list.error && !list.rows) {
    return (
      <EmptyState
        icon={ExclamationTriangleIcon}
        iconClassName="text-rose-400"
        title={failure}
        description={list.error.message}
        action={<button type="button" onClick={list.reload} className={headerButton}>Try again</button>}
      />
    )
  }
  if (!rows) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>
  if (rows.length === 0) return <EmptyState icon={MagnifyingGlassIcon} title={empty.title} description={empty.description} />
  return (
    <div className={`space-y-8 transition-opacity ${list.rows ? '' : 'opacity-60'}`} aria-busy={list.loading}>
      {byDay(rows).map((d) => (
        <PageSection key={d.day} title={dayHeading(d.day, today)}>
          <ul className="border-t border-line">{d.rows.map((r) => <li key={r.id} className="border-b border-line py-3">{row(r)}</li>)}</ul>
        </PageSection>
      ))}
      {list.olderError && <p role="alert" className="text-sm text-rose-700">{list.olderError}</p>}
      {list.next ? (
        <button type="button" onClick={() => void list.older()} disabled={list.olderBusy} className={headerButton}>
          {list.olderBusy ? 'Loading…' : 'Show older'}
        </button>
      ) : end && <p className="text-sm text-slate-500">{end}</p>}
    </div>
  )
}

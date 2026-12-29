'use client'

// Admin Panel → School setup → Bring in your lists (full admins): drop the
// files the school already has, and every import so far.

import { useCallback, useEffect, useState } from 'react'
import { ArrowUpTrayIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import ImportOff from '@/components/listImport/ImportOff'
import ListDropZone from '@/components/listImport/ListDropZone'
import PastImports from '@/components/listImport/PastImports'
import YearWarning from '@/components/listImport/YearWarning'
import Navbar from '@/components/navbar/Navbar'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD, headerButton } from '@/components/shell/PageHeader'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { listImports } from '@/services/listImportService'
import type { ImportList } from '@/services/types/listImport'
import { useSelectedYear } from '@/store/useSchoolYearStore'

export default function ImportPage() {
  const [list, setList] = useState<ImportList | null>(null)
  const [failed, setFailed] = useState(false)
  // A new import goes into the school year chosen in the menu.
  const year = useSelectedYear()

  const load = useCallback(() => listImports().then(
    (answer) => { setList(answer); setFailed(false) },
    () => setFailed(true),
  ), [])
  useEffect(() => { void load() }, [load])

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Bring in your lists" back={<AdminBackLink />} />
        <div className={`${PAGE_BODY} max-w-4xl`}>
          {list?.enabled ? (
            <div className="space-y-10">
              <div>
                <p className={PAGE_LEAD}>
                  Drop in the spreadsheets you already have. We set up your students, staff and classes from them{year && <>, for the <strong className="font-semibold text-slate-700">{year.label}</strong> school year</>}.
                </p>
                <YearWarning year={year && { id: year.schoolYearId, label: year.label }} otherwise="To use another year, choose it at the top of the menu first." />
                <ListDropZone />
              </div>
              <PastImports imports={list.batches} onChange={(batches) => setList({ ...list, batches })} />
            </div>
          ) : list ? (
            <ImportOff icon={ArrowUpTrayIcon} />
          ) : failed ? (
            <EmptyState
              icon={ExclamationTriangleIcon}
              title="Your imports didn’t load"
              action={<button type="button" onClick={() => { setFailed(false); void load() }} className={headerButton}>Try again</button>}
            />
          ) : (
            <div role="status" aria-label="Loading" className="py-16"><Spinner /></div>
          )}
        </div>
      </main>
    </>
  )
}

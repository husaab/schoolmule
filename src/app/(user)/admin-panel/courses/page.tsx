'use client'

// Courses: what the school teaches in Grades 9 to 12. A class of a course
// takes its grade and how its mark is made up. One that classes have used
// can't be deleted, only archived: old marks go on naming it.

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArchiveBoxIcon, ArrowUturnLeftIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import CourseModal from '@/components/highSchool/courses/CourseModal'
import { wordsOf } from '@/components/highSchool/words'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import GroupHeading from '@/components/shared/GroupHeading'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD, headerPrimary } from '@/components/shell/PageHeader'
import { useAccess } from '@/hooks/useAccess'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { byGrade, creditWords, recipeLine } from '@/lib/courses'
import { archiveCourse, deleteCourse, getCourses } from '@/services/highSchoolService'
import type { Course, CourseList } from '@/services/types/highSchool'
import { useNotificationStore } from '@/store/useNotificationStore'

const SETTINGS = '/admin-panel/school-settings'
const iconButton =
  'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-fill hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:w-9'
const textLink = 'font-medium text-accent hover:text-accent-strong'

export default function CoursesPage() {
  const notify = useNotificationStore((s) => s.showNotification)
  const { topGrade, credits } = useSchoolGrades()
  const { canOpen } = useAccess()
  const [list, setList] = useState<CourseList | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<{ course: Course | null } | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const load = useCallback(() => getCourses().then((l) => { setList(l); setFailed(false) }, () => setFailed(true)), [])
  useEffect(() => { if (topGrade) void load() }, [load, topGrade])

  const run = async (change: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await change()
      await load()
      notify(done, 'success')
    } catch (err) {
      notify(wordsOf(err, "That didn't work. Try again."), 'error')
    } finally {
      setBusy(false)
    }
  }
  const archive = (c: Course) => setConfirm({
    title: `Archive ${c.code}?`,
    message: <><strong>{c.title}</strong> will no longer be offered when making a class.</>,
    consequences: ['Its classes, marks and credits stay as they are.', 'You can bring it back at any time.'],
    confirmLabel: 'Archive course', tone: 'warning',
    onConfirm: () => run(() => archiveCourse(c.courseId, true), `${c.code} was archived.`),
  })
  const remove = (c: Course) => setConfirm({
    title: `Delete ${c.code}?`,
    message: <><strong>{c.title}</strong> will be deleted from your list. No class has used it.</>,
    confirmLabel: 'Delete course', tone: 'danger',
    onConfirm: () => run(() => deleteCourse(c.courseId), `${c.code} was deleted.`),
  })

  const row = (c: Course) => (
    <li key={c.courseId} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-2.5">
      <span className="w-20 shrink-0 font-semibold text-slate-900">{c.code}</span>
      <span className="min-w-0 flex-1 basis-56">
        <span className="block text-sm font-medium text-slate-900">{c.title}</span>
        <span className="block text-sm text-slate-500">
          {[c.typeLabel ?? (c.isMinistry ? null : 'Your own course'), c.isMinistry && creditWords(c.creditValue), c.online && 'Online'].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="basis-full text-sm text-slate-500 md:basis-72">
        {recipeLine(c.recipe)}
        {c.ministryRecipe === false && <span className="block text-amber-800">Not the Ministry’s usual split</span>}
      </span>
      <span className="w-24 text-sm text-slate-500">{c.classes === 0 ? 'No classes' : `${c.classes} class${c.classes === 1 ? '' : 'es'}`}</span>
      <span className="ml-auto flex items-center">
        <button type="button" title="Edit" aria-label={`Edit ${c.code}`} disabled={busy} onClick={() => setOpen({ course: c })} className={iconButton}>
          <PencilSquareIcon className="h-4 w-4" aria-hidden />
        </button>
        {c.archived ? (
          <button type="button" title="Bring back" aria-label={`Bring back ${c.code}`} disabled={busy} onClick={() => void run(() => archiveCourse(c.courseId, false), `${c.code} is offered again.`)} className={iconButton}>
            <ArrowUturnLeftIcon className="h-4 w-4" aria-hidden />
          </button>
        ) : (
          <button type="button" title="Archive" aria-label={`Archive ${c.code}`} disabled={busy} onClick={() => archive(c)} className={iconButton}>
            <ArchiveBoxIcon className="h-4 w-4" aria-hidden />
          </button>
        )}
        <button type="button" title={c.taken ? 'Classes have used it, so it can only be archived' : 'Delete'} aria-label={`Delete ${c.code}`} disabled={busy || c.taken} onClick={() => remove(c)} className={iconButton}>
          <TrashIcon className="h-4 w-4" aria-hidden />
        </button>
      </span>
    </li>
  )

  const active = list?.courses.filter((c) => !c.archived) ?? []
  const archived = list?.courses.filter((c) => c.archived) ?? []
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader
          title="Courses"
          meta={list && active.length > 0 ? `${active.length} course${active.length === 1 ? '' : 's'}` : undefined}
          back={<AdminBackLink />}
          primary={topGrade && (
            <button type="button" onClick={() => setOpen({ course: null })} disabled={!list} className={headerPrimary}>
              <PlusIcon className="h-4 w-4" aria-hidden /> Add course
            </button>
          )}
        />
        <div className={`${PAGE_BODY} max-w-6xl`}>
          <p className={PAGE_LEAD}>What you teach in Grades 9 to 12. A class of a course takes its grade and how its mark is made up, so every class of it is marked the same way.</p>

          {!topGrade && (
            <p className="text-sm text-slate-600">
              High school grades are off for your school. {canOpen(SETTINGS) ? <Link href={SETTINGS} className={textLink}>Turn them on in School Settings</Link> : 'An administrator can turn them on in School Settings.'}
            </p>
          )}
          {topGrade && !credits && (
            <p className="mb-5 max-w-[68ch] rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
              Ontario credits are off, so Ministry course codes can’t be used yet. Courses of your own work now.{' '}
              {canOpen(SETTINGS) && <Link href={SETTINGS} className="font-medium underline">Ask for credits in School Settings</Link>}
            </p>
          )}
          {topGrade && !list && !failed && <div className="flex justify-center py-24"><Spinner size="lg" /></div>}
          {!list && failed && (
            <p className="text-sm text-slate-600">
              The courses couldn’t be loaded. <button type="button" onClick={() => void load()} className={`cursor-pointer ${textLink}`}>Try again</button>
            </p>
          )}
          {list && active.length === 0 && (
            <div className="py-10 text-center">
              <p className="font-display text-lg font-semibold text-slate-900">No courses yet</p>
              <p className="mx-auto mt-1 max-w-[52ch] text-sm text-slate-500">{credits ? 'Type a Ministry code such as ENG1D and SchoolMule fills in the rest. Then make a class of it.' : 'Add the courses you teach, then make a class of each.'}</p>
            </div>
          )}
          {byGrade(active).map((g) => (
            <section key={g.grade} aria-label={`Grade ${g.grade}`} className="mb-7">
              <h2 className="border-b border-line pb-1.5 font-display text-lg font-semibold text-slate-900">Grade {g.grade}</h2>
              <ul>{g.courses.map(row)}</ul>
            </section>
          ))}
          {archived.length > 0 && (
            <section className="mt-8">
              <GroupHeading label="Archived" count={`${archived.length}, no longer offered`} collapsed={!showArchived} onToggle={() => setShowArchived((v) => !v)} />
              {showArchived && <ul>{archived.map(row)}</ul>}
            </section>
          )}
        </div>
      </main>
      {list && (
        <CourseModal
          isOpen={open !== null}
          course={open?.course ?? null}
          list={list}
          onClose={() => setOpen(null)}
          onSaved={(_, done) => { setOpen(null); notify(done, 'success'); void load() }}
        />
      )}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}

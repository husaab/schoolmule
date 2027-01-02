'use client'

// Attendance Settings: what families can do and are told (FamilySwitches), and
// the school's own list of why a student was absent or late, offered on every attendance roll. A reason on saved attendance can't
// be deleted, only retired: old days keep showing it, rolls stop offering it.

import { useCallback, useEffect, useState } from 'react'
import { ArrowDownIcon, ArrowUpIcon, ArrowUturnLeftIcon, ArchiveBoxIcon, PencilSquareIcon, PlusIcon, TagIcon, TrashIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import FamilySwitches from '@/components/attendance/reports/FamilySwitches'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { excusedLabel, moveReason } from '@/lib/attendanceReasons'
import {
  createAttendanceReason,
  deleteAttendanceReason,
  getAttendanceReasons,
  orderAttendanceReasons,
  updateAttendanceReason,
} from '@/services/attendanceService'
import type { AttendanceReason } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'
import PageHeader, { PAGE_BODY, headerPrimary } from '@/components/shell/PageHeader'

const iconButton =
  'inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:cursor-not-allowed disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

/** The reason being added (no id) or edited. */
type Draft = { reasonId?: string; label: string; excused: boolean; was?: AttendanceReason }

export default function AttendanceReasonsPage() {
  const notify = useNotificationStore((s) => s.showNotification)
  const [reasons, setReasons] = useState<AttendanceReason[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  const load = useCallback(
    () =>
      getAttendanceReasons().then(
        (list) => {
          setReasons(list)
          setFailed(false)
        },
        () => setFailed(true),
      ),
    [],
  )
  useEffect(() => {
    void load()
  }, [load])

  /** Runs a change; every one answers the whole list. -> whether it worked */
  const run = async (change: () => Promise<AttendanceReason[]>, done?: string) => {
    setBusy(true)
    try {
      setReasons(await change())
      if (done) notify(done, 'success')
      return true
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That did not work. Try again.', 'error')
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveDraft = async () => {
    if (!draft) return
    const { reasonId, excused } = draft
    const label = draft.label.trim()
    const ok = await run(
      () => (reasonId ? updateAttendanceReason(reasonId, { label, excused }) : createAttendanceReason({ label, excused })),
      reasonId ? 'Reason saved.' : `${label} was added.`,
    )
    if (ok) setDraft(null)
  }

  const move = (r: AttendanceReason, by: -1 | 1) => {
    const before = reasons
    if (!before) return
    const next = moveReason(before, r.reasonId, by)
    setReasons(next)
    void run(() => orderAttendanceReasons(next.map((x) => x.reasonId))).then((ok) => !ok && setReasons(before))
  }

  const retire = (r: AttendanceReason) =>
    setConfirm({
      title: 'Retire this reason?',
      message: (
        <>
          <strong>{r.label}</strong> will no longer be offered when taking attendance.
        </>
      ),
      consequences: ['Days that already have it keep showing it, to staff and families.', 'You can bring it back at any time.'],
      confirmLabel: 'Retire reason',
      tone: 'warning',
      onConfirm: async () => void (await run(() => updateAttendanceReason(r.reasonId, { retired: true }), `${r.label} was retired.`)),
    })
  const remove = (r: AttendanceReason) =>
    setConfirm({
      title: 'Delete this reason?',
      message: (
        <>
          <strong>{r.label}</strong> will be deleted. Nothing uses it.
        </>
      ),
      confirmLabel: 'Delete reason',
      tone: 'danger',
      onConfirm: async () => void (await run(() => deleteAttendanceReason(r.reasonId), `${r.label} was deleted.`)),
    })

  const active = reasons?.filter((r) => !r.retired) ?? []
  const retired = reasons?.filter((r) => r.retired) ?? []

  const row = (r: AttendanceReason, i: number, list: AttendanceReason[]) => (
    <li key={r.reasonId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:px-5">
      <span className="min-w-0 basis-full break-words text-sm font-medium text-slate-900 sm:flex-1 sm:basis-0">{r.label}</span>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.excused ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
        {excusedLabel(r.excused)}
      </span>
      <span className="ml-auto flex items-center">
        {!r.retired && (
          <>
            <button type="button" aria-label={`Move ${r.label} up`} disabled={busy || i === 0} onClick={() => move(r, -1)} className={iconButton}>
              <ArrowUpIcon className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" aria-label={`Move ${r.label} down`} disabled={busy || i === list.length - 1} onClick={() => move(r, 1)} className={iconButton}>
              <ArrowDownIcon className="h-4 w-4" aria-hidden />
            </button>
          </>
        )}
        <button
          type="button"
          title="Edit"
          aria-label={`Edit ${r.label}`}
          disabled={busy}
          onClick={() => setDraft({ reasonId: r.reasonId, label: r.label, excused: r.excused, was: r })}
          className={iconButton}
        >
          <PencilSquareIcon className="h-4 w-4" aria-hidden />
        </button>
        {r.retired ? (
          <button
            type="button"
            title="Bring back"
            aria-label={`Bring back ${r.label}`}
            disabled={busy}
            onClick={() => void run(() => updateAttendanceReason(r.reasonId, { retired: false }), `${r.label} is offered again.`)}
            className={iconButton}
          >
            <ArrowUturnLeftIcon className="h-4 w-4" aria-hidden />
          </button>
        ) : (
          <button type="button" title="Retire" aria-label={`Retire ${r.label}`} disabled={busy} onClick={() => retire(r)} className={iconButton}>
            <ArchiveBoxIcon className="h-4 w-4" aria-hidden />
          </button>
        )}
        <button
          type="button"
          title={r.inUse ? 'On saved attendance or a family’s report, so it can’t be deleted' : 'Delete'}
          aria-label={`Delete ${r.label}`}
          disabled={busy || r.inUse}
          onClick={() => remove(r)}
          className={iconButton}
        >
          <TrashIcon className="h-4 w-4" aria-hidden />
        </button>
      </span>
    </li>
  )

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="min-h-screen bg-white pt-page-top lg:ml-sidebar">
        <PageHeader
          title="Attendance settings"
          back={<AdminBackLink />}
          primary={(
            <button type="button" onClick={() => setDraft({ label: '', excused: true })} disabled={!reasons} className={headerPrimary}>
              <PlusIcon className="h-4 w-4" aria-hidden /> Add reason
            </button>
          )}
        />
        <div className={`${PAGE_BODY} max-w-3xl`}>
          <FamilySwitches />
          <h2 className="font-display text-lg font-semibold text-slate-900">Reasons</h2>
          <p className="mb-4 mt-1 max-w-[68ch] text-sm text-slate-600">Offered when a student is marked absent or late. Families see the reason and whether it is excused.</p>

          {!reasons && !failed && (
            <div className="flex justify-center py-24">
              <Spinner size="lg" />
            </div>
          )}
          {!reasons && failed && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              The reasons could not be loaded.{' '}
              <button type="button" onClick={() => void load()} className="cursor-pointer font-medium text-cyan-700 hover:text-cyan-800">
                Try again
              </button>
            </div>
          )}
          {reasons && (
            <>
              {active.length > 0 ? (
                <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">{active.map(row)}</ul>
              ) : (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                  No reasons are offered. Staff can still write a note on an absence.
                </p>
              )}
              {retired.length > 0 && (
                <section className="mt-8">
                  <h2 className="mb-1 text-base font-semibold text-slate-900">Retired</h2>
                  <p className="mb-3 text-sm text-slate-500">Still shown on the days that have them, no longer offered.</p>
                  <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">{retired.map(row)}</ul>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <Modal isOpen={draft !== null} onClose={() => setDraft(null)} size="md">
        {draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void saveDraft()
            }}
          >
            <ModalHeader title={draft.reasonId ? 'Edit reason' : 'Add reason'} icon={TagIcon} />
            <ModalBody>
              <Field label="Name" htmlFor="reason-label" required>
                <input
                  id="reason-label"
                  autoFocus
                  value={draft.label}
                  maxLength={60}
                  placeholder="e.g. School trip"
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-slate-700">Counts as</legend>
                <div className="grid grid-cols-2 gap-2">
                  {[true, false].map((excused) => (
                    <label
                      key={String(excused)}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                        draft.excused === excused ? 'border-cyan-500 bg-cyan-50 text-cyan-900' : 'border-slate-200 text-slate-700'
                      }`}
                    >
                      <input type="radio" name="excused" checked={draft.excused === excused} onChange={() => setDraft({ ...draft, excused })} className="accent-cyan-600" />
                      {excusedLabel(excused)}
                    </label>
                  ))}
                </div>
              </fieldset>
              {draft.was?.inUse && (draft.was.excused !== draft.excused || draft.was.label !== draft.label.trim()) && (
                <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                  This reason is on saved attendance. The change shows on those days too, for staff and families.
                </p>
              )}
            </ModalBody>
            <ModalFooter>
              <Button type="button" variant="secondary" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={busy} disabled={!draft.label.trim()}>
                {draft.reasonId ? 'Save' : 'Add reason'}
              </Button>
            </ModalFooter>
          </form>
        )}
      </Modal>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}

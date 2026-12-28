'use client'

// Admin Panel → School Bells. Everything is edited in dialogs over this one
// page; every change reloads it.

import { useCallback, useState } from 'react'
import { BellAlertIcon, ExclamationTriangleIcon, PlusIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { deleteBell, deleteBellDay, saveBellDay, setBellsEnabled, updateBell } from '@/services/bellService'
import { clock, longDate } from '@/lib/bells/format'
import { deviceWarning, todayOf } from '@/lib/bells/page'
import type { Bell, BellDay, BellDevice } from '@/services/types/bells'
import AddDeviceModal from './AddDeviceModal'
import BellList from './BellList'
import BellModal from './BellModal'
import DayChangeModal from './DayChangeModal'
import DayChangesCard from './DayChangesCard'
import DevicesCard from './DevicesCard'
import RingNowModal from './RingNowModal'
import SoundsCard from './SoundsCard'
import TimetableModal from './TimetableModal'
import { ConfirmModal, useBellToast } from './parts'
import { useBells } from './useBells'
import PageHeader, { PAGE_BODY, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'

type Open =
  | { kind: 'bell'; bell: Bell | null; copy?: boolean }
  | { kind: 'deleteBell'; bell: Bell }
  | { kind: 'timetable' }
  | { kind: 'day'; day: BellDay | null }
  | { kind: 'device'; device: BellDevice | null }
  | { kind: 'ring' }
  | null

const linkButton = 'cursor-pointer rounded font-semibold underline underline-offset-2 hover:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

export default function BellsScreen() {
  const { page, failed, now, reload, reloadDevices } = useBells()
  const [open, setOpen] = useState<Open>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const toast = useBellToast()
  const close = useCallback(() => setOpen(null), [])

  const saved = (message: string) => {
    toast.saved(message)
    void reload()
  }
  /** A change made straight on the page, with no dialog to show an error in. */
  const doIt = async (change: () => Promise<unknown>, message?: string) => {
    try {
      await change()
      if (message) toast.saved(message)
    } catch (err) {
      toast.failed(err)
    }
    await reload()
  }

  const onPaired = useCallback(
    (name: string) => {
      setOpen(null)
      toast.saved(`${name} is connected`)
      void reload()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- toast is the same store function every time
    [reload],
  )

  const header = (
    <PageHeader
      title="School Bells"
      back={<AdminBackLink />}
      actions={page && (
        <button
          type="button"
          className={headerButton}
          disabled={!page.devices.some((d) => d.paired)}
          title={page.devices.some((d) => d.paired) ? undefined : 'Add a bell device first'}
          onClick={() => setOpen({ kind: 'ring' })}
        >
          <BellAlertIcon className="h-4 w-4" /> Ring now
        </button>
      )}
      primary={page && <button type="button" className={headerPrimary} onClick={() => setOpen({ kind: 'bell', bell: null })}><PlusIcon className="h-4 w-4" /> Add bell</button>}
    />
  )

  if (!page) {
    return (
      <>
        {header}
        <div className={`${PAGE_BODY} max-w-7xl`}>
        {failed ? (
          <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-sm text-slate-600">The bells couldn’t be loaded.</p>
            <Button variant="secondary" className="mt-4" onClick={() => void reload()}>Try again</Button>
          </div>
        ) : (
          <div aria-busy="true" aria-label="Loading" className="space-y-6">
            <div className="h-20 animate-pulse rounded-2xl bg-slate-200/60" />
            <div className="h-80 animate-pulse rounded-2xl bg-slate-200/60" />
          </div>
        )}
        </div>
      </>
    )
  }

  const today = todayOf(page, now)
  const warning = deviceWarning(page)
  const noDevice = !page.devices.some((d) => d.paired)

  return (
    <>
      {header}
      <div className={`${PAGE_BODY} max-w-7xl`}>
      <div className="space-y-3">
        {!page.settings.enabled && (
          <p className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-900">
            <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
            <span>All bells are paused. <button type="button" className={linkButton} onClick={() => void doIt(() => setBellsEnabled(true), 'Bells are back on')}>Turn bells back on</button></span>
          </p>
        )}
        {warning && (
          <p className={`flex items-center gap-3 rounded-2xl border px-5 py-3.5 text-sm ${noDevice ? 'border-cyan-200 bg-cyan-50 text-cyan-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
            <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
            <span>{warning}{noDevice && <> <button type="button" className={linkButton} onClick={() => setOpen({ kind: 'device', device: null })}>Add a bell device</button></>}</span>
          </p>
        )}
        <section aria-label="Today" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div>
            <p className="text-xs font-medium text-slate-500">{longDate(today.date)}</p>
            <p className="mt-0.5 font-medium text-slate-900">{today.line}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {today.silenced ? (
              <Button variant="secondary" onClick={() => void doIt(() => deleteBellDay(today.date), 'Today’s bells are back on')}>Turn today’s bells back on</Button>
            ) : (
              today.canSilence && <Button variant="secondary" onClick={() => void doIt(() => saveBellDay(today.date, { silent: true }), 'No more bells today')}>No more bells today</Button>
            )}
            <Button variant="secondary" onClick={() => setOpen({ kind: 'day', day: null })}>Change one day</Button>
          </div>
        </section>
      </div>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <BellList
          page={page}
          busyId={busyId}
          onAdd={() => setOpen({ kind: 'bell', bell: null })}
          onFill={() => setOpen({ kind: 'timetable' })}
          onEdit={(bell) => setOpen({ kind: 'bell', bell })}
          onCopy={(bell) => setOpen({ kind: 'bell', bell, copy: true })}
          onDelete={(bell) => setOpen({ kind: 'deleteBell', bell })}
          onToggle={async (bell, on) => {
            setBusyId(bell.id)
            await doIt(() => updateBell(bell.id, { enabled: on }))
            setBusyId(null)
          }}
          onPause={(paused) => void doIt(() => setBellsEnabled(!paused), paused ? 'All bells are paused' : 'Bells are back on')}
        />
        <div className="space-y-6">
          <DevicesCard page={page} onAdd={() => setOpen({ kind: 'device', device: null })} onConnect={(device) => setOpen({ kind: 'device', device })} onChanged={reload} />
          <DayChangesCard days={page.days} onAdd={() => setOpen({ kind: 'day', day: null })} onEdit={(day) => setOpen({ kind: 'day', day })} onChanged={reload} />
          <SoundsCard sounds={page.sounds} onChanged={reload} />
        </div>
      </div>

      {open?.kind === 'bell' && <BellModal bell={open.bell} copy={open.copy} sounds={page.sounds} onSaved={saved} onClose={close} />}
      {open?.kind === 'timetable' && <TimetableModal sounds={page.sounds} onSaved={saved} onClose={close} />}
      {open?.kind === 'day' && <DayChangeModal page={page} day={open.day} onSaved={saved} onClose={close} />}
      {open?.kind === 'ring' && <RingNowModal page={page} reloadDevices={reloadDevices} onClose={close} />}
      {open?.kind === 'device' && <AddDeviceModal device={open.device} reloadDevices={reloadDevices} onPaired={onPaired} onClose={() => { close(); void reload() }} />}
      {open?.kind === 'deleteBell' && (
        <ConfirmModal
          title={`Delete the ${clock(open.bell.timeMin)} bell?`} action="Delete" body="It stops ringing from now on."
          onConfirm={async () => {
            await deleteBell(open.bell.id)
            saved('Bell deleted')
          }}
          onClose={close}
        />
      )}
      </div>
    </>
  )
}

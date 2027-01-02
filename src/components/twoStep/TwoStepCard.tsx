'use client'
// Settings → Two-step sign-in, for staff and parents: whether a code is asked
// for after the password, where it comes from, and the devices that skip it.

import { useCallback, useEffect, useState } from 'react'
import { ShieldCheckIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { NOT_GOOGLE, changesFor, codeFailure, deviceText, recoveryText, statusText, type TwoStepChange } from '@/lib/twoStep'
import { forgetAllDevices, forgetDevice, getTwoStep } from '@/services/twoStepService'
import type { RememberedDevice, TwoStepStatus } from '@/services/types/twoStep'
import { useNotificationStore } from '@/store/useNotificationStore'
import TwoStepDialog from './TwoStepDialog'

function Devices({ devices, onChanged }: { devices: RememberedDevice[]; onChanged: (status: TwoStepStatus) => void }) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [busy, setBusy] = useState<string | null>(null)
  const forget = async (id: string, run: () => ReturnType<typeof forgetAllDevices>) => {
    setBusy(id)
    try {
      onChanged((await run()).data)
    } catch (err) {
      showNotification(codeFailure(err), 'error')
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="mt-6 border-t border-slate-100 pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900">Remembered devices</h4>
        {devices.length > 1 && (
          <button type="button" disabled={busy !== null} onClick={() => void forget('all', forgetAllDevices)} className="cursor-pointer text-sm font-medium text-rose-700 hover:underline disabled:opacity-60">
            Forget all
          </button>
        )}
      </div>
      <p className="mt-0.5 text-sm text-slate-500">These aren&apos;t asked for a code. Forget one you no longer use.</p>
      <ul className="mt-2 divide-y divide-slate-100">
        {devices.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0 text-sm">
              <p className="font-medium text-slate-900">{d.label}</p>
              <p className="text-slate-500">{deviceText(d)}</p>
            </div>
            <Button type="button" variant="secondary" loading={busy === d.id} disabled={busy !== null} aria-label={`Forget ${d.label}`} onClick={() => void forget(d.id, () => forgetDevice(d.id))}>
              Forget
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function TwoStepCard() {
  const [status, setStatus] = useState<TwoStepStatus | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [change, setChange] = useState<TwoStepChange | null>(null)

  const load = useCallback(
    () =>
      getTwoStep().then(
        (res) => {
          setStatus(res.data)
          setFailure(null)
        },
        (err: unknown) => setFailure(codeFailure(err)),
      ),
    [],
  )
  useEffect(() => {
    void load()
  }, [load])

  // Students, somebody still waiting to be let in, or the server has it off.
  if (status && !status.available) return null
  const recovery = status && status.recoveryCodesLeft !== null ? recoveryText(status.recoveryCodesLeft) : null

  return (
    <section aria-labelledby="two-step-heading" className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <div className="mb-2 flex items-center gap-3">
        <ShieldCheckIcon className="h-5 w-5 text-slate-400" aria-hidden="true" />
        <h3 id="two-step-heading" className="text-lg font-semibold text-slate-900">Two-step sign-in</h3>
      </div>
      {failure ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p role="alert" className="text-rose-700">{failure}</p>
          <Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button>
        </div>
      ) : !status ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          <p className="max-w-xl text-sm leading-relaxed text-slate-600">{statusText(status)} {NOT_GOOGLE}</p>
          {recovery && <p className={`mt-2 max-w-xl text-sm ${recovery.few ? 'font-medium text-amber-800' : 'text-slate-600'}`}>{recovery.text}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {changesFor(status).map(({ change: to, label }, i) => (
              <Button key={to} type="button" variant={i === 0 && status.method === null && !status.askedBySchool ? 'primary' : 'secondary'} onClick={() => setChange(to)}>
                {label}
              </Button>
            ))}
          </div>
          {status.askedBySchool && status.method !== null && <p className="mt-3 text-sm text-slate-500">Your school asks for a code, so this can&apos;t be turned off.</p>}
          {status.devices.length > 0 && <Devices devices={status.devices} onChanged={setStatus} />}
        </>
      )}
      {change && status && <TwoStepDialog key={change} change={change} status={status} onChanged={setStatus} onClose={() => setChange(null)} />}
    </section>
  )
}

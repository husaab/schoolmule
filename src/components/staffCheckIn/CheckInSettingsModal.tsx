'use client'

// Staff Attendance → Check-in settings. Four tabs:
//   Wi-Fi             the school networks a check-in must come from (add the
//                     one this device is on, rename, remove)
//   Days without Wi-Fi  days check-in works from anywhere (the Wi-Fi is
//                     down): add, edit, remove; staff see it in their window
//   Start times       when staff are expected in: the school's rule and each
//                     person's own
//   Reminders         the morning nudge and the leaving one
// Every change answers with the whole settings page, so the tabs stay in step.

import { useEffect, useState } from 'react'
import { WifiIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { ModalHeader, ModalBody, ModalFooter, Field, FieldRow, Button, inputClass, selectClass } from '@/components/shared/modalKit'
import {
  addCurrentNetwork,
  addWifiFreeDay,
  clearExpectedTime,
  getCheckInSetup,
  removeNetwork,
  removeWifiFreeDay,
  renameNetwork,
  saveCheckInSettings,
  setExpectedTime,
  updateWifiFreeDay,
} from '@/services/staffCheckInService'
import type { CheckInSettings, CheckInSetup, WifiFreeDay } from '@/services/types/staffCheckIn'
import { hhmmLabel, rangeLabel } from '@/lib/staffCheckIn'
import { useNotificationStore } from '@/store/useNotificationStore'

type Tab = 'wifi' | 'days' | 'times' | 'reminders'

const TABS: { key: Tab; label: string }[] = [
  { key: 'wifi', label: 'Wi-Fi' },
  { key: 'days', label: 'Days without Wi-Fi' },
  { key: 'times', label: 'Start times' },
  { key: 'reminders', label: 'Reminders' },
]

const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

interface Props {
  isOpen: boolean
  onClose: () => void
  /** Open on this tab. */
  initialTab?: Tab
  /** Something changed that the page shows (the board's banners). */
  onChanged?: () => void
}

export default function CheckInSettingsModal({ isOpen, onClose, initialTab = 'wifi', onChanged }: Props) {
  // The body mounts each time the window opens, so it reads the settings afresh.
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="2xl">
      <SettingsBody onClose={onClose} initialTab={initialTab} onChanged={onChanged} />
    </Modal>
  )
}

function SettingsBody({ onClose, initialTab = 'wifi', onChanged }: Omit<Props, 'isOpen'>) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [setup, setSetup] = useState<CheckInSetup | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getCheckInSetup()
      .then(setSetup)
      .catch((err) => setError(message(err, 'Could not load the check-in settings')))
  }, [])

  /** Runs a change; true when it saved. */
  const apply = async (send: () => Promise<CheckInSetup>, done: string): Promise<boolean> => {
    try {
      setSetup(await send())
      notify(done, 'success')
      onChanged?.()
      return true
    } catch (err) {
      notify(message(err, 'Could not save'), 'error')
      return false
    }
  }

  return (
    <>
      <ModalHeader title="Check-in settings" subtitle="Where staff can check in, and when they're expected" icon={WifiIcon} />
      <div className="border-b border-slate-100 bg-white px-6 pt-3">
        <div className="-mb-px flex gap-4 overflow-x-auto" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`whitespace-nowrap border-b-2 pb-2.5 text-sm font-medium transition-colors cursor-pointer ${
                tab === t.key ? 'border-cyan-500 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <ModalBody>
        {error ? (
          <p className="text-sm text-rose-600">{error}</p>
        ) : !setup ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : tab === 'wifi' ? (
          <WifiTab setup={setup} apply={apply} />
        ) : tab === 'days' ? (
          <DaysTab setup={setup} apply={apply} />
        ) : tab === 'times' ? (
          <TimesTab setup={setup} apply={apply} />
        ) : (
          <RemindersTab setup={setup} apply={apply} />
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>Done</Button>
      </ModalFooter>
    </>
  )
}

type Apply = (send: () => Promise<CheckInSetup>, done: string) => Promise<boolean>

const linkButton = 'text-sm font-medium text-slate-500 hover:text-slate-800 cursor-pointer disabled:opacity-50'

// ─── Wi-Fi ─────────────────────────────────────────────────────────────

function WifiTab({ setup, apply }: { setup: CheckInSetup; apply: Apply }) {
  const [label, setLabel] = useState('School Wi-Fi')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<{ id: string; label: string } | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const { device, networks } = setup

  const run = async (send: () => Promise<CheckInSetup>, done: string) => {
    setBusy(true)
    const ok = await apply(send, done)
    setBusy(false)
    return ok
  }

  return (
    <div className="space-y-5">
      <p className="text-sm leading-relaxed text-slate-600">
        Check in and check out only work on these networks. &ldquo;I&apos;m not in today&rdquo; works from anywhere.
        {networks.length === 0 && ' Until you add one, check-ins are taken from anywhere.'}
      </p>

      <div className="rounded-xl border border-slate-200 p-4">
        {device.savedAs ? (
          <p className="text-sm text-emerald-700">This device is on a saved network: {device.savedAs}.</p>
        ) : !device.usable ? (
          <p className="text-sm text-amber-800">
            This device&apos;s network can&apos;t be saved. Make sure it&apos;s on the school Wi-Fi, not mobile data or a VPN.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              If you&apos;re at school on the staff Wi-Fi now, save this network. Anyone on it can then check in.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} className={inputClass} aria-label="Network name" />
              <Button
                loading={busy}
                onClick={() => run(() => addCurrentNetwork(label.trim() || 'School Wi-Fi'), 'Network saved')}
                className="whitespace-nowrap"
              >
                Add the network I&apos;m on now
              </Button>
            </div>
          </div>
        )}
      </div>

      {networks.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {networks.map((n) => (
            <li key={n.id} className="px-4 py-3">
              {editing?.id === n.id ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={editing.label}
                    onChange={(e) => setEditing({ id: n.id, label: e.target.value })}
                    maxLength={80}
                    className={inputClass}
                    aria-label="Network name"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
                    <Button
                      loading={busy}
                      onClick={async () => (await run(() => renameNetwork(n.id, editing.label.trim()), 'Network renamed')) && setEditing(null)}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              ) : removing === n.id ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-700">
                    Remove {n.label}?{networks.length === 1 && ' It is the last one, so check-ins will be taken from anywhere again.'}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setRemoving(null)} disabled={busy}>Cancel</Button>
                    <Button variant="danger" loading={busy} onClick={async () => (await run(() => removeNetwork(n.id), 'Network removed')) && setRemoving(null)}>
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{n.label}</p>
                    <p className="truncate font-mono text-xs text-slate-400">{n.address}</p>
                  </div>
                  <button type="button" onClick={() => setEditing({ id: n.id, label: n.label })} className={linkButton}>Rename</button>
                  <button type="button" onClick={() => setRemoving(n.id)} className="text-sm font-medium text-rose-600 hover:text-rose-700 cursor-pointer">Remove</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs leading-relaxed text-slate-400">
        A school&apos;s connection can have two addresses (older and newer devices). If someone at school is told they&apos;re not on the
        Wi-Fi, open these settings on their device and add the network they&apos;re on.
      </p>
    </div>
  )
}

// ─── Days without Wi-Fi ────────────────────────────────────────────────

function DayForm({
  initial,
  today,
  onCancel,
  onSave,
}: {
  initial: { startDate: string; endDate: string; reason: string }
  today: string
  onCancel: (() => void) | null
  onSave: (body: { startDate: string; endDate: string; reason: string | null }) => Promise<boolean>
}) {
  const [startDate, setStartDate] = useState(initial.startDate)
  const [endDate, setEndDate] = useState(initial.endDate)
  const [reason, setReason] = useState(initial.reason)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    const ok = await onSave({ startDate, endDate: endDate && endDate >= startDate ? endDate : startDate, reason: reason.trim() || null })
    setBusy(false)
    if (ok && !onCancel) {
      setStartDate(today)
      setEndDate(today)
      setReason('')
    }
  }

  return (
    <div className="space-y-3">
      <FieldRow>
        <Field label="First day" htmlFor="free-start">
          <input
            id="free-start"
            type="date"
            min={today}
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value)
              if (!endDate || endDate < e.target.value) setEndDate(e.target.value)
            }}
            className={inputClass}
          />
        </Field>
        <Field label="Last day" htmlFor="free-end" hint="The same day for just one.">
          <input id="free-end" type="date" min={startDate || today} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
        </Field>
      </FieldRow>
      <Field label="Reason" htmlFor="free-reason" hint="Optional. Staff see it in their check-in window.">
        <input id="free-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. The Wi-Fi is down" className={inputClass} />
      </Field>
      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>}
        <Button loading={busy} onClick={save} disabled={!startDate}>
          {onCancel ? 'Save' : 'Add'}
        </Button>
      </div>
    </div>
  )
}

function DaysTab({ setup, apply }: { setup: CheckInSetup; apply: Apply }) {
  const [editing, setEditing] = useState<WifiFreeDay | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { today, wifiFreeDays } = setup

  return (
    <div className="space-y-5">
      <p className="text-sm leading-relaxed text-slate-600">
        On these days staff can check in and out from anywhere, for when the school Wi-Fi is down. They see &ldquo;Wi-Fi not needed
        today&rdquo; in their check-in window, and their taps are marked that way in the export.
        {setup.networks.length === 0 && ' (Check-ins are taken from anywhere until you save the school network.)'}
      </p>

      <div className="rounded-xl border border-slate-200 p-4">
        <p className="mb-3 text-sm font-medium text-slate-800">Add days</p>
        <DayForm
          initial={{ startDate: today, endDate: today, reason: '' }}
          today={today}
          onCancel={null}
          onSave={(body) => apply(() => addWifiFreeDay(body), 'Days without Wi-Fi saved')}
        />
      </div>

      {wifiFreeDays.length === 0 ? (
        <p className="text-sm text-slate-500">No days coming up.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {wifiFreeDays.map((d) => (
            <li key={d.id} className="px-4 py-3">
              {editing?.id === d.id ? (
                <DayForm
                  initial={{ startDate: d.startDate, endDate: d.endDate, reason: d.reason ?? '' }}
                  today={today}
                  onCancel={() => setEditing(null)}
                  onSave={async (body) => {
                    const ok = await apply(() => updateWifiFreeDay(d.id, body), 'Days without Wi-Fi saved')
                    if (ok) setEditing(null)
                    return ok
                  }}
                />
              ) : removing === d.id ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-700">
                    Remove {rangeLabel(d.startDate, d.endDate)}? Check-in will need the school Wi-Fi again those days.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setRemoving(null)} disabled={busy}>Cancel</Button>
                    <Button
                      variant="danger"
                      loading={busy}
                      onClick={async () => {
                        setBusy(true)
                        if (await apply(() => removeWifiFreeDay(d.id), 'Removed')) setRemoving(null)
                        setBusy(false)
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {rangeLabel(d.startDate, d.endDate)}
                      {d.startDate <= today && today <= d.endDate && (
                        <span className="ml-2 rounded-md bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-700">Today</span>
                      )}
                    </p>
                    {d.reason && <p className="truncate text-xs text-slate-500">{d.reason}</p>}
                  </div>
                  <button type="button" onClick={() => setEditing(d)} className={linkButton}>Edit</button>
                  <button type="button" onClick={() => setRemoving(d.id)} className="text-sm font-medium text-rose-600 hover:text-rose-700 cursor-pointer">Remove</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ─── Start times ───────────────────────────────────────────────────────

const ruleOptions = (workDayStart: string | null) => [
  { value: 'school_start', label: `School start time${workDayStart ? ` (${hhmmLabel(workDayStart)})` : ''}`, hint: 'From the pay schedule.' },
  { value: 'fixed', label: 'A set time', hint: 'The same for everyone.' },
  { value: 'first_class', label: 'Their first class', hint: 'From the published timetable. On a day without a class, the school start time.' },
] as const

function TimesTab({ setup, apply }: { setup: CheckInSetup; apply: Apply }) {
  const [rule, setRule] = useState(setup.settings.expectedRule)
  const [time, setTime] = useState(setup.settings.expectedTime ?? '08:30')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<{ userId: string; rule: 'fixed' | 'first_class'; time: string } | null>(null)
  const dirty = rule !== setup.settings.expectedRule || (rule === 'fixed' && time !== setup.settings.expectedTime)

  const saveSchool = async () => {
    setBusy(true)
    const body: CheckInSettings = { ...setup.settings, expectedRule: rule, expectedTime: rule === 'fixed' ? time : null }
    await apply(() => saveCheckInSettings(body), 'Start time saved')
    setBusy(false)
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Everyone</h3>
        <p className="text-sm text-slate-600">When is someone expected in? It sets lateness in the export and when the morning reminder goes out.</p>
        <div className="space-y-2">
          {ruleOptions(setup.workDayStart).map((o) => (
            <label key={o.value} className={`flex cursor-pointer gap-3 rounded-xl border px-4 py-3 ${rule === o.value ? 'border-cyan-300 bg-cyan-50/50' : 'border-slate-200'}`}>
              <input type="radio" name="expected-rule" checked={rule === o.value} onChange={() => setRule(o.value)} className="mt-0.5 accent-cyan-600" />
              <span>
                <span className="block text-sm font-medium text-slate-800">{o.label}</span>
                <span className="block text-xs text-slate-500">{o.hint}</span>
              </span>
              {o.value === 'fixed' && rule === 'fixed' && (
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${inputClass} ml-auto w-32`} aria-label="Set time" />
              )}
            </label>
          ))}
        </div>
        <div className="flex justify-end">
          <Button loading={busy} disabled={!dirty} onClick={saveSchool}>Save</Button>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Someone&apos;s own time</h3>
        <p className="text-sm text-slate-600">For part-timers or anyone who starts later. Their own time comes before the rule above.</p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {setup.people.map((p) => (
            <li key={p.userId} className="px-4 py-2.5">
              {editing?.userId === p.userId ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">{p.name}</span>
                  <select
                    value={editing.rule}
                    onChange={(e) => setEditing({ ...editing, rule: e.target.value as 'fixed' | 'first_class' })}
                    className={`${selectClass} sm:w-44`}
                    aria-label="Their start"
                  >
                    <option value="fixed">A set time</option>
                    <option value="first_class">Their first class</option>
                  </select>
                  {editing.rule === 'fixed' && (
                    <input type="time" value={editing.time} onChange={(e) => setEditing({ ...editing, time: e.target.value })} className={`${inputClass} sm:w-32`} aria-label="Their time" />
                  )}
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
                    <Button
                      loading={busy}
                      onClick={async () => {
                        setBusy(true)
                        const ok = await apply(
                          () => setExpectedTime(p.userId, { rule: editing.rule, time: editing.rule === 'fixed' ? editing.time : null }),
                          `${p.name}'s start saved`,
                        )
                        setBusy(false)
                        if (ok) setEditing(null)
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{p.name}</span>
                  <span className="text-sm text-slate-500">
                    {p.override ? (p.override.rule === 'fixed' ? hhmmLabel(p.override.time) : 'Their first class') : 'Everyone’s rule'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditing({ userId: p.userId, rule: p.override?.rule ?? 'fixed', time: p.override?.time ?? setup.settings.expectedTime ?? '08:30' })}
                    className={linkButton}
                  >
                    {p.override ? 'Change' : 'Set'}
                  </button>
                  {p.override && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true)
                        await apply(() => clearExpectedTime(p.userId), `${p.name} follows everyone's rule again`)
                        setBusy(false)
                      }}
                      className="text-sm font-medium text-rose-600 hover:text-rose-700 cursor-pointer disabled:opacity-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

// ─── Reminders ─────────────────────────────────────────────────────────

function RemindersTab({ setup, apply }: { setup: CheckInSetup; apply: Apply }) {
  const [morning, setMorning] = useState(setup.settings.morningReminder)
  const [grace, setGrace] = useState(String(setup.settings.graceMinutes))
  const [leaving, setLeaving] = useState(setup.settings.leavingReminderTime ?? '')
  const [busy, setBusy] = useState(false)
  const graceNumber = Number(grace)
  const graceOk = Number.isInteger(graceNumber) && graceNumber >= 0 && graceNumber <= 120
  const dirty =
    morning !== setup.settings.morningReminder ||
    graceNumber !== setup.settings.graceMinutes ||
    (leaving || null) !== setup.settings.leavingReminderTime

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">Reminders arrive as notifications on the SchoolMule app, only on someone&apos;s work days.</p>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 px-4 py-3">
        <input type="checkbox" checked={morning} onChange={(e) => setMorning(e.target.checked)} className="mt-0.5 accent-cyan-600" />
        <span className="flex-1">
          <span className="block text-sm font-medium text-slate-800">Remind anyone who hasn&apos;t checked in</span>
          <span className="block text-xs text-slate-500">Sent once, a few minutes after their start time.</span>
        </span>
      </label>
      {morning && (
        <Field label="Minutes after their start time" htmlFor="grace" hint="0 to 120.">
          <input id="grace" type="number" min={0} max={120} value={grace} onChange={(e) => setGrace(e.target.value)} className={`${inputClass} w-32`} />
        </Field>
      )}
      <Field label="Remind anyone still checked in at" htmlFor="leaving" hint="Leave empty for no leaving reminder.">
        <div className="flex items-center gap-2">
          <input id="leaving" type="time" value={leaving} onChange={(e) => setLeaving(e.target.value)} className={`${inputClass} w-40`} />
          {leaving && (
            <button type="button" onClick={() => setLeaving('')} className={linkButton}>Clear</button>
          )}
        </div>
      </Field>
      <div className="flex justify-end">
        <Button
          loading={busy}
          disabled={!dirty || !graceOk}
          onClick={async () => {
            setBusy(true)
            await apply(
              () => saveCheckInSettings({ ...setup.settings, morningReminder: morning, graceMinutes: graceNumber, leavingReminderTime: leaving || null }),
              'Reminders saved',
            )
            setBusy(false)
          }}
        >
          Save
        </Button>
      </div>
    </div>
  )
}

'use client'

// Attendance Settings → Families: whether parents can report an absence here,
// are told when their child is marked absent, and see when the office signed
// their child in or out. All off until the school turns them on.

import { useEffect, useState } from 'react'
import { Switch } from '@/components/bells/parts'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import { getAbsenceSettings, saveAbsenceSettings } from '@/services/attendanceService'
import type { AbsenceSettings } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'

const ROWS: { key: keyof AbsenceSettings; label: string; hint: string }[] = [
  {
    key: 'familiesReport',
    label: 'Parents can report an absence',
    hint: 'In the parent portal and the app, a parent says that a child is away, coming late or leaving early. It shows on attendance that day; it never marks anyone by itself.',
  },
  {
    key: 'notifyAbsent',
    label: 'Tell parents when a child is marked absent',
    hint: 'By email and on their phone, 10 minutes after General Attendance is saved for today. Not when the family told the school, the mark has an excused reason, or it was corrected in the meantime.',
  },
  { key: 'notifyLate', label: 'Also when a child is marked late', hint: 'The same way, for a Late mark.' },
  {
    key: 'familiesSeeTimes',
    label: 'Parents see arrival and pickup times',
    hint: 'When the office signs a child in or out, the time shows on the parents’ Attendance page. Never who collected the child, nor the staff note.',
  },
]

export default function FamilySwitches() {
  const notify = useNotificationStore((s) => s.showNotification)
  const [settings, setSettings] = useState<AbsenceSettings | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    getAbsenceSettings().then((s) => { setSettings(s); setFailed(false) }, () => setFailed(true))
  }, [attempt])

  const save = async (patch: Partial<AbsenceSettings>) => {
    setBusy(true)
    try {
      setSettings(await saveAbsenceSettings(patch))
      notify('Saved.', 'success')
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That did not work. Try again.', 'error')
    } finally {
      setBusy(false)
    }
  }
  const change = (key: keyof AbsenceSettings, on: boolean) => {
    if (key !== 'notifyAbsent' || !on) return void save({ [key]: on })
    setConfirm({
      title: 'Start telling parents?',
      message: 'From now on, the parents of every child marked absent on General Attendance get an email, and a notification if they have the app.',
      consequences: ['Only for today’s attendance. Days filled in later tell nobody.', 'Each family hears once, and again only if the child turns out to be at school.', 'You can turn it off at any time.'],
      confirmLabel: 'Turn on',
      tone: 'warning',
      onConfirm: () => save({ notifyAbsent: true }),
    })
  }

  return (
    <section className="mb-10" aria-label="Families">
      <h2 className="font-display text-lg font-semibold text-slate-900">Families</h2>
      {!settings ? (
        <p className="mt-2 text-sm text-slate-600">
          {failed ? (
            <>
              These settings could not be loaded.{' '}
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
            </>
          ) : 'Loading…'}
        </p>
      ) : (
        <ul className="mt-2 border-t border-line">
          {ROWS.filter((row) => row.key !== 'notifyLate' || settings.notifyAbsent).map((row) => (
            <li key={row.key} className={`flex items-start gap-4 border-b border-line py-3.5 ${row.key === 'notifyLate' ? 'pl-5' : ''}`}>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{row.label}</span>
                <span className="mt-0.5 block max-w-[62ch] text-sm text-slate-600">{row.hint}</span>
              </span>
              <Switch on={settings[row.key]} label={row.label} disabled={busy} onChange={(on) => change(row.key, on)} />
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </section>
  )
}

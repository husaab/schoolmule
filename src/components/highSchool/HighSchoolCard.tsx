'use client'

// Admin Panel → School Settings → High school: Grades 9 to 12 on or off, the
// highest grade, the school's Ministry details, and Ontario credits.

import { useCallback, useEffect, useState } from 'react'
import { AcademicCapIcon } from '@heroicons/react/24/outline'
import { Button, Field, FieldRow, inputClass, selectClass } from '@/components/shared/modalKit'
import { SECONDARY_GRADES } from '@/lib/grades'
import { creditStanding, FAMILIES_SEE, highSchoolInput, highSchoolProblem } from '@/lib/highSchool'
import { getHighSchoolSettings, requestCreditAuthority, saveHighSchoolSettings } from '@/services/highSchoolService'
import { refreshSession } from '@/services/sessionSync'
import type { FamiliesSee, HighSchoolSettings, HighSchoolSettingsInput, SecondaryGrade } from '@/services/types/highSchool'
import { useNotificationStore } from '@/store/useNotificationStore'

const words = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

function Form({ settings, onSaved }: { settings: HighSchoolSettings; onSaved: (s: HighSchoolSettings) => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [form, setForm] = useState<HighSchoolSettingsInput>(() => highSchoolInput(settings))
  const [busy, setBusy] = useState<'save' | 'ask' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const problem = highSchoolProblem(form)
  const changed = JSON.stringify(form) !== JSON.stringify(highSchoolInput(settings))
  const standing = creditStanding(settings)
  const set = <K extends keyof HighSchoolSettingsInput>(key: K, value: HighSchoolSettingsInput[K]) => {
    setError(null)
    setForm((f) => ({ ...f, [key]: value }))
  }

  const run = async (what: 'save' | 'ask', call: () => Promise<HighSchoolSettings>, done: string) => {
    setBusy(what)
    setError(null)
    try {
      const next = await call()
      onSaved(next)
      setForm(highSchoolInput(next))
      await refreshSession()
      notify(done, 'success')
    } catch (err) {
      setError(words(err, "That couldn't be saved. Try again."))
    } finally {
      setBusy(null)
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!problem) void run('save', () => saveHighSchoolSettings(form), 'High school settings saved')
      }}
    >
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} className="mt-1 h-4 w-4 cursor-pointer accent-cyan-600" />
        <span>
          <span className="block font-medium text-slate-900">We teach high school grades</span>
          <span className="block text-sm text-slate-600">Adds Grade 9 and up for students, classes, courses and report cards. Your other grades stay as they are.</span>
        </span>
      </label>

      {form.enabled && (
        <>
          <FieldRow>
            <Field label="Highest grade" htmlFor="hs-top-grade" hint="Students in this grade graduate at the end of the year.">
              <select id="hs-top-grade" value={form.topGrade} onChange={(e) => set('topGrade', e.target.value as SecondaryGrade)} className={selectClass}>
                {SECONDARY_GRADES.map((g) => <option key={g} value={g}>Grade {g}</option>)}
              </select>
            </Field>
            <Field label="Ministry school number (BSID)" htmlFor="hs-bsid" hint="6 digits. Printed on report cards and transcripts.">
              <input id="hs-bsid" inputMode="numeric" value={form.ministrySchoolNumber} onChange={(e) => set('ministrySchoolNumber', e.target.value)} className={inputClass} />
            </Field>
          </FieldRow>
          <FieldRow>
            <Field label="School board" htmlFor="hs-board" hint="Leave blank for a private school.">
              <input id="hs-board" value={form.boardName} onChange={(e) => set('boardName', e.target.value)} className={inputClass} />
            </Field>
            <Field label="Board number" htmlFor="hs-board-number">
              <input id="hs-board-number" value={form.boardNumber} onChange={(e) => set('boardNumber', e.target.value)} className={inputClass} />
            </Field>
          </FieldRow>
          <Field label="Parents and students see final marks and credits" htmlFor="hs-families" hint={FAMILIES_SEE.find((f) => f.value === form.familiesSee)?.hint}>
            <select id="hs-families" value={form.familiesSee} onChange={(e) => set('familiesSee', e.target.value as FamiliesSee)} className={selectClass}>
              {FAMILIES_SEE.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </Field>
        </>
      )}

      {(error || problem) && <p role="alert" className="text-sm text-rose-700">{error || problem}</p>}

      {settings.enabled && form.enabled && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-side px-4 py-3">
          <div className="min-w-0 flex-1 basis-72">
            <p className="text-sm font-medium text-slate-900">{standing.title}</p>
            <p className="mt-0.5 text-sm text-slate-600">{standing.text}</p>
          </div>
          {standing.canAsk && (
            <Button type="button" variant="secondary" loading={busy === 'ask'} disabled={busy !== null || changed}
              onClick={() => void run('ask', requestCreditAuthority, 'Sent. SchoolMule will check it.')}>
              Ask SchoolMule
            </Button>
          )}
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" loading={busy === 'save'} disabled={!changed || Boolean(problem) || busy !== null}>Save high school settings</Button>
      </div>
    </form>
  )
}

export default function HighSchoolCard() {
  const [settings, setSettings] = useState<HighSchoolSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => getHighSchoolSettings().then(
    (s) => { setError(null); setSettings(s) },
    (err: unknown) => setError(words(err, "The high school settings couldn't be loaded.")),
  ), [])
  useEffect(() => { void load() }, [load])

  return (
    <section className="mb-6 rounded-lg border border-gray-200 bg-white shadow-sm" aria-labelledby="high-school-heading">
      <div className="border-b border-gray-200 px-6 py-4">
        <h2 id="high-school-heading" className="flex items-center gap-2 text-xl font-semibold">
          <AcademicCapIcon className="h-6 w-6" />
          High school
        </h2>
        <p className="mt-1 text-sm text-gray-600">Grades 9 to 12, and Ontario credits if your school grants them.</p>
      </div>
      <div className="p-6">
        {error ? (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <span>{error}</span>
            <Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button>
          </div>
        ) : settings ? <Form settings={settings} onSaved={setSettings} /> : <p className="text-sm text-gray-500">Loading…</p>}
      </div>
    </section>
  )
}

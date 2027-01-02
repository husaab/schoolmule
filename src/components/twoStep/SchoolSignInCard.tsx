'use client'
// Admin Panel → School Settings → Signing in: who is asked for a code after
// the password. Full administrators only, like the API.

import { useCallback, useEffect, useState } from 'react'
import { ShieldCheckIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { useAccess } from '@/hooks/useAccess'
import { SCHOOL_CHOICES, SCHOOL_INTRO, SCHOOL_MEANS, codeFailure } from '@/lib/twoStep'
import { getSchoolSignIn, saveSchoolSignIn } from '@/services/twoStepService'
import type { SchoolAsks, SchoolSignIn } from '@/services/types/twoStep'
import { useNotificationStore } from '@/store/useNotificationStore'

export default function SchoolSignInCard() {
  const { fullAdmin } = useAccess()
  return fullAdmin ? <Card /> : null
}

function Card() {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [saved, setSaved] = useState<SchoolSignIn | null>(null)
  const [ask, setAsk] = useState<SchoolAsks>('off')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const show = (next: SchoolSignIn) => {
    setSaved(next)
    setAsk(next.ask)
  }
  const load = useCallback(
    () =>
      getSchoolSignIn().then(
        (res) => {
          show(res.data)
          setFailure(null)
        },
        (err: unknown) => setFailure(codeFailure(err)),
      ),
    [],
  )
  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    setSaving(true)
    try {
      show((await saveSchoolSignIn(ask)).data)
      showNotification('Saved', 'success')
    } catch (err) {
      showNotification(codeFailure(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="signing-in-heading" className="mb-6 rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="border-b border-gray-200 px-6 py-4">
        <h2 id="signing-in-heading" className="flex items-center gap-2 text-xl font-semibold">
          <ShieldCheckIcon className="h-6 w-6" aria-hidden="true" />
          Signing in
        </h2>
        <p className="mt-1 text-sm text-gray-600">{SCHOOL_INTRO}</p>
      </div>
      <div className="p-6">
        {failure ? (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <span>{failure}</span>
            <Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button>
          </div>
        ) : !saved ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void save() }}>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-900">Who is asked for a code</legend>
              {SCHOOL_CHOICES.map((c) => (
                <label key={c.ask} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50">
                  <input type="radio" name="two-step-ask" value={c.ask} checked={ask === c.ask} disabled={saving} onChange={() => setAsk(c.ask)} className="mt-0.5 h-4 w-4 cursor-pointer accent-accent" />
                  <span className="text-sm">
                    <span className="font-medium text-slate-900">{c.label}</span>
                    <span className="block text-slate-500">{c.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {ask !== 'off' && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">{SCHOOL_MEANS}</p>}
            {!saved.available && <p className="mt-3 text-sm text-amber-800">Codes are switched off on SchoolMule&apos;s side for the moment. Your choice is kept for when they are back.</p>}
            <div className="mt-4 flex justify-end">
              <Button type="submit" loading={saving} disabled={ask === saved.ask}>Save</Button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}

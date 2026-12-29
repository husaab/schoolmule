'use client'

// School Settings → Setup checklist: the way back to Get started for a school
// that made itself, once an admin has hidden the page. Nothing for any other school.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { headerButton } from '@/components/shell/PageHeader'
import { GET_STARTED_PATH } from '@/lib/schoolSetup'
import { getSchoolSetup, reopenSetup } from '@/services/schoolSetupService'
import { refreshSession } from '@/services/sessionSync'
import { useNotificationStore } from '@/store/useNotificationStore'

export default function ChecklistAgain() {
  const router = useRouter()
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    getSchoolSetup().then(
      (setup) => { if (current) setHidden(setup.school.origin === 'self_serve' && !setup.open) },
      () => {}, // Without an answer there is nothing to offer.
    )
    return () => { current = false }
  }, [])

  if (!hidden) return null

  const show = async () => {
    setBusy(true)
    try {
      await reopenSetup()
      await refreshSession()
      router.push(GET_STARTED_PATH)
    } catch (err) {
      showNotification(err instanceof Error && err.message ? err.message : "The checklist couldn't be shown. Try again.", 'error')
      setBusy(false)
    }
  }

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-6 py-4 shadow-sm">
      <div>
        <h2 className="text-xl font-semibold">Setup checklist</h2>
        <p className="mt-1 text-sm text-gray-600">The Get started page is hidden. Everything you added is still here.</p>
      </div>
      <button type="button" disabled={busy} onClick={() => void show()} className={headerButton}>Show the setup checklist again</button>
    </div>
  )
}

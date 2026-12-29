'use client'

// Get started: where a founder lands from /start. The next things to do on the
// left, the setup checklist on the right, until they hide it (School Settings
// brings it back).

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ClipboardDocumentCheckIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import PageHeader, { PAGE_BODY, PAGE_LEAD, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import ListDropZone from '@/components/listImport/ListDropZone'
import Spinner from '@/components/Spinner'
import StartStepper from '@/components/start/StartStepper'
import EmptyState from '@/components/ui/EmptyState'
import { roleHome } from '@/lib/authRouting'
import { nextPeople, readyTitle, setupComplete } from '@/lib/schoolSetup'
import { userSchoolName } from '@/lib/schoolUtils'
import { dismissSetup, getSchoolSetup, reopenSetup } from '@/services/schoolSetupService'
import { refreshSession } from '@/services/sessionSync'
import type { SchoolSetup } from '@/services/types/schoolSetup'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import NextSteps from './NextSteps'
import SetPasswordModal from './SetPasswordModal'
import SetupChecklist from './SetupChecklist'

const said = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export default function GetStarted() {
  const router = useRouter()
  const user = useUserStore((s) => s.user)
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [setup, setSetup] = useState<SchoolSetup | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [choosingPassword, setChoosingPassword] = useState(false)

  const loaded = useRef(false)

  const load = useCallback(async () => {
    try {
      const next = await getSchoolSetup()
      loaded.current = true
      setSetup(next)
      setFailed(false)
      // The menu may have been read before a logo went up, or before another admin hid the page.
      const { user: now } = useUserStore.getState()
      if ((now.schoolLogoUrl ?? null) !== next.school.logoUrl || Boolean(now.schoolSetupOpen) !== next.open) void refreshSession()
    } catch {
      setFailed(true)
      if (loaded.current) showNotification("The checklist couldn't be updated. Refresh the page to see the latest.", 'error')
    }
  }, [showNotification])
  useEffect(() => { void load() }, [load])

  const onStep = (steps: Partial<SchoolSetup['steps']>) =>
    setSetup((s) => s && { ...s, steps: { ...s.steps, ...steps } })

  const hide = async () => {
    setBusy(true)
    try {
      await dismissSetup()
      await refreshSession()
      showNotification('Get started is hidden. You can bring it back from School Settings.', 'success')
      router.push(roleHome(user.role))
    } catch (err) {
      showNotification(said(err, "The page couldn't be hidden. Try again."), 'error')
      setBusy(false)
    }
  }

  const show = async () => {
    setBusy(true)
    try {
      await reopenSetup()
      await Promise.all([load(), refreshSession()])
    } catch (err) {
      showNotification(said(err, "The checklist couldn't be shown. Try again."), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!setup) {
    return (
      <>
        <PageHeader title="Get started" />
        <div className={PAGE_BODY}>
          {failed ? (
            <EmptyState
              icon={ExclamationTriangleIcon}
              title="Your setup checklist didn’t load"
              action={<button type="button" onClick={() => void load()} className={headerButton}>Try again</button>}
            />
          ) : (
            <div role="status" aria-label="Loading" className="py-16"><Spinner /></div>
          )}
        </div>
      </>
    )
  }

  if (!setup.open) {
    const selfServe = setup.school.origin === 'self_serve'
    return (
      <>
        <PageHeader title="Get started" />
        <div className={PAGE_BODY}>
          <EmptyState
            icon={ClipboardDocumentCheckIcon}
            title={selfServe ? 'The setup checklist is hidden' : 'Your school is already set up'}
            description={selfServe ? 'Nothing you added is gone. You can show the checklist again whenever you like.' : undefined}
            action={(
              <div className="flex flex-wrap justify-center gap-2">
                {selfServe && <button type="button" disabled={busy} onClick={() => void show()} className={headerButton}>Show it again</button>}
                <Link href={roleHome(user.role)} className={headerPrimary}>Go to your dashboard</Link>
              </div>
            )}
          />
        </div>
      </>
    )
  }

  const complete = setupComplete(setup)
  return (
    <>
      <PageHeader title={readyTitle(setup.school.name || userSchoolName(user), user.fullName)} />
      <div className={`${PAGE_BODY} max-w-6xl`}>
        <p className={PAGE_LEAD}>
          {complete ? 'Everything on the list is done, so you can hide this page now.'
            : setup.features.listImport ? 'Now bring in your lists. Drop in what you already have and we’ll set up your students, staff and classes from it.'
            : 'Now add your students, classes and staff. Start small: you can add more, or change anything, whenever you like.'}
        </p>
        {nextPeople(setup) && <div className="mb-6 max-w-md"><StartStepper step="lists" /></div>}
        <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <NextSteps setup={setup} onAdded={() => void load()} listImport={<ListDropZone />} />
          <SetupChecklist
            setup={setup}
            onStep={onStep}
            onChoosePassword={() => setChoosingPassword(true)}
            onHide={() => void hide()}
            hiding={busy}
          />
        </div>
      </div>
      <SetPasswordModal
        isOpen={choosingPassword}
        onClose={() => setChoosingPassword(false)}
        onSaved={() => {
          setChoosingPassword(false)
          onStep({ password: true })
        }}
      />
    </>
  )
}

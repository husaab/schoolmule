'use client'
// One change to how somebody signs in: a code first, then the change. Adding
// an authenticator app has two more steps (scan it, keep the recovery codes).

import { useCallback, useEffect, useRef, useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { OPEN_IN_APP, changeDone, changeText, changeTitle, codeFailure, questionText, spacedKey, type TwoStepChange } from '@/lib/twoStep'
import { askForCode, confirmApp, newRecoveryCodes, resendCode, startApp, turnOffTwoStep, turnOnEmailCodes } from '@/services/twoStepService'
import type { AppSetup, CodeQuestion, TwoStepStatus } from '@/services/types/twoStep'
import { useNotificationStore } from '@/store/useNotificationStore'
import CodeEntry from './CodeEntry'
import RecoveryCodes from './RecoveryCodes'

interface Props {
  change: TwoStepChange
  status: TwoStepStatus
  onChanged: (status: TwoStepStatus) => void
  onClose: () => void
}

function AddApp({ setup, onCode, onStartAgain }: { setup: AppSetup; onCode: (code: string) => Promise<void>; onStartAgain: () => void }) {
  return (
    <div className="space-y-5">
      <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600">
        <li>Open an authenticator app on your phone, like Google Authenticator, Microsoft Authenticator or 1Password.</li>
        <li>Choose to add an account, and scan this picture.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      <div className="flex flex-col items-center gap-3 rounded-xl bg-slate-50 px-4 py-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data: picture made for this one setup */}
        <img src={setup.qr} alt="QR code to scan with your authenticator app" width={180} height={180} className="rounded-lg bg-white p-2" />
        {/* A phone can't scan its own screen. */}
        <a href={setup.uri} className="text-center text-sm font-medium text-cyan-700 hover:underline sm:hidden">{OPEN_IN_APP}</a>
        <p className="text-center text-sm text-slate-600">
          Can&apos;t scan it? Type this key into the app:
          <span className="mt-1 block select-all font-mono text-slate-900">{spacedKey(setup.key)}</span>
        </p>
      </div>
      <CodeEntry
        question={{ ticket: setup.ticket, method: 'app', email: '', minutes: setup.minutes }}
        intro="The code from the app:"
        recovery={false}
        submitLabel="Turn on"
        onCode={onCode}
        onStartAgain={onStartAgain}
        startAgainLabel="Start again"
      />
    </div>
  )
}

export default function TwoStepDialog({ change, status, onChanged, onClose }: Props) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  // Kept as it was when the dialog opened: the title must not change once the change is made.
  const [title] = useState(() => changeTitle(change, status))
  const [question, setQuestion] = useState<CodeQuestion | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [setup, setSetup] = useState<AppSetup | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)

  const ask = useCallback(
    () =>
      askForCode().then(
        (res) => setQuestion(res.data),
        (err: unknown) => setFailure(codeFailure(err)),
      ),
    [],
  )
  // Once per opening: each one sends an email.
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    void ask()
  }, [ask])
  const startAgain = () => {
    setFailure(null)
    setSetup(null)
    setQuestion(null)
    void ask()
  }

  const done = (next: TwoStepStatus) => {
    onChanged(next)
    showNotification(changeDone(change), 'success')
  }
  const proved = async (code: string) => {
    const proof = { ticket: question!.ticket, code }
    if (change === 'app') return setSetup((await startApp(proof)).data)
    if (change === 'recovery') {
      const { data } = await newRecoveryCodes(proof)
      onChanged(data.status)
      return setCodes(data.recoveryCodes)
    }
    done((await (change === 'email' ? turnOnEmailCodes : turnOffTwoStep)(proof)).data)
    onClose()
  }
  const appCode = async (code: string) => {
    const { data } = await confirmApp({ ticket: setup!.ticket, code })
    done(data.status)
    setCodes(data.recoveryCodes)
  }

  return (
    <Modal isOpen onClose={onClose} size="md" ariaLabel={title}>
      <ModalHeader title={codes ? 'Your recovery codes' : title} />
      <ModalBody>
        {codes ? (
          <RecoveryCodes codes={codes} email={status.email} />
        ) : setup ? (
          <AddApp setup={setup} onCode={appCode} onStartAgain={startAgain} />
        ) : failure ? (
          <div className="space-y-4">
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{failure}</p>
            <Button type="button" variant="secondary" onClick={startAgain}>Try again</Button>
          </div>
        ) : question ? (
          <CodeEntry
            key={question.ticket}
            question={question}
            intro={<>{changeText(change)} {questionText(question)}</>}
            submitLabel={change === 'off' ? 'Turn off' : change === 'app' ? 'Continue' : change === 'recovery' ? 'Make new codes' : 'Confirm'}
            onCode={proved}
            onResend={resendCode}
            onStartAgain={startAgain}
            startAgainLabel="Start again"
          />
        ) : (
          <p role="status" className="text-sm text-slate-500">{status.method === 'app' ? 'One moment…' : 'Sending you a code…'}</p>
        )}
      </ModalBody>
      {codes && (
        <ModalFooter>
          <Button type="button" onClick={onClose}>I saved them</Button>
        </ModalFooter>
      )}
    </Modal>
  )
}

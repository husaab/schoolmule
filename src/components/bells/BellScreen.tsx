'use client'

// schoolmule.ca/bell: the screen on the tablet or computer by a school's
// speakers. It has no signed-in user and no sidebar, and never reloads
// itself; a code from School Bells connects it once, for good. All the
// ringing is lib/bells/runner; this only draws what it says.

import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { BellAlertIcon, ExclamationTriangleIcon, SpeakerWaveIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { BELL_TOKEN_KEY, pairBellDevice, unpairBellDevice } from '@/services/bellDeviceService'
import { clock, longDate, plural, quietReason, schoolTime, whenText } from '@/lib/bells/format'
import { createBellRunner, forgetBells, type RunnerView } from '@/lib/bells/runner'
import { messageOf } from './parts'
import { webBellPlatform, webStore } from './webBellPlatform'

// ── Connected or not ────────────────────────────────────────────────────

const tokenListeners = new Set<() => void>()
const setToken = (token: string | null) => {
  if (token === null) webStore.remove(BELL_TOKEN_KEY)
  else webStore.set(BELL_TOKEN_KEY, token)
  tokenListeners.forEach((fn) => fn())
}
/** This device's token; undefined while the page is still starting. */
const useToken = (): string | null | undefined =>
  useSyncExternalStore(
    (fn) => {
      tokenListeners.add(fn)
      return () => tokenListeners.delete(fn)
    },
    () => webStore.get(BELL_TOKEN_KEY),
    () => undefined,
  )

/** Only one tab rings: the one holding this lock. Another waits, and takes over when that tab closes. */
function useOnlyTab(): boolean {
  const [second, setSecond] = useState(false)
  useEffect(() => {
    if (!('locks' in navigator)) return
    const leave = new AbortController()
    let release = () => {}
    const hold = () =>
      new Promise<void>((resolve) => {
        release = resolve
        if (leave.signal.aborted) resolve()
      })
    navigator.locks
      .request('sm-bell', { ifAvailable: true }, (lock) => {
        if (lock) return hold()
        if (leave.signal.aborted) return
        setSecond(true)
        navigator.locks
          .request('sm-bell', { signal: leave.signal }, () => {
            setSecond(false)
            return hold()
          })
          .catch(() => {}) // left before its turn
      })
      .catch(() => {})
    return () => {
      leave.abort()
      release()
    }
  }, [])
  return !second
}

// ── Pieces ──────────────────────────────────────────────────────────────

const Shell = ({ top, children, bottom }: { top?: React.ReactNode; children: React.ReactNode; bottom?: React.ReactNode }) => (
  <main className="fixed inset-0 flex flex-col overflow-y-auto bg-slate-950 text-white">
    <div className="flex min-h-16 items-center justify-between gap-4 px-6 py-4 text-sm text-slate-300 sm:px-10">{top}</div>
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-6 py-6 text-center">{children}</div>
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-6 py-5 text-sm text-slate-400">{bottom}</div>
  </main>
)

const BigButton = ({ children, tone = 'teal', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'teal' | 'rose' | 'quiet' }) => {
  const tones = {
    teal: 'bg-teal-500 text-slate-950 hover:bg-teal-400',
    rose: 'bg-rose-600 text-white hover:bg-rose-500',
    quiet: 'border border-slate-700 text-slate-100 hover:bg-slate-800',
  }
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-14 cursor-pointer items-center justify-center gap-3 rounded-2xl px-8 text-lg font-semibold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-300/60 disabled:cursor-wait disabled:opacity-60 ${tones[tone]}`}
    >
      {children}
    </button>
  )
}

const LinkButton = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="min-h-11 cursor-pointer rounded-lg px-2 underline-offset-4 hover:text-white hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300">
    {children}
  </button>
)

const Notice = ({ children }: { children: React.ReactNode }) => (
  <p className="flex max-w-xl items-start gap-2.5 rounded-xl bg-amber-400/10 px-4 py-3 text-left text-sm leading-relaxed text-amber-200">
    <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0" />
    <span>{children}</span>
  </p>
)

const TIPS = [
  'Plug in the charger, and leave it plugged in.',
  'Connect your speakers by Bluetooth, or plug in the audio cable.',
  'Turn this device’s volume all the way up, then set the loudness on the speakers.',
  'Turn on Do Not Disturb, so messages don’t sound through the speakers.',
  'Keep this screen open and in front. On an iPad use Guided Access, on an Android tablet use app pinning, and on a computer give it its own window.',
  'Turn off sleep in the device’s settings if the screen still goes dark.',
  'Press Test bell, and walk to the far end of the school to listen.',
]

const TipsModal = ({ onClose }: { onClose: () => void }) => (
  <Modal isOpen onClose={onClose} size="lg" closeOnEscape ariaLabel="Setting up this device">
    <ModalHeader title="Setting up this device" icon={SpeakerWaveIcon} />
    <ModalBody>
      <ol className="list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-slate-700 marker:font-semibold marker:text-slate-400">
        {TIPS.map((tip) => <li key={tip}>{tip}</li>)}
      </ol>
    </ModalBody>
    <ModalFooter><Button onClick={onClose}>Done</Button></ModalFooter>
  </Modal>
)

const AskModal = ({ title, body, action, onYes, onClose }: { title: string; body: string; action: string; onYes: () => void; onClose: () => void }) => (
  <Modal isOpen onClose={onClose} size="sm" closeOnEscape ariaLabel={title}>
    <ModalHeader title={title} tone="danger" icon={ExclamationTriangleIcon} />
    <ModalBody><ConfirmBody>{body}</ConfirmBody></ModalBody>
    <ModalFooter>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="danger" onClick={() => { onYes(); onClose() }}>{action}</Button>
    </ModalFooter>
  </Modal>
)

// ── Setting up ──────────────────────────────────────────────────────────

function ConnectForm() {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const connect = async () => {
    setBusy(true)
    setError('')
    try {
      setToken((await pairBellDevice(code, 'web', 'web')).token)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <Shell top={<span className="font-display text-base font-semibold text-white">SchoolMule</span>}>
      <BellAlertIcon className="h-12 w-12 text-teal-400" />
      <h1 className="mt-5 max-w-xl text-balance font-display text-3xl font-semibold sm:text-4xl">Set up this device to ring your school’s bells</h1>
      <p className="mt-4 max-w-md text-slate-300">In SchoolMule, open Admin Panel, School Bells, then Add a bell device. Type the code it shows you here.</p>
      <form className="mt-8 w-full max-w-sm space-y-3" onSubmit={(e) => { e.preventDefault(); void connect() }}>
        <input
          aria-label="Code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="XXXX-XXXX"
          className="w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-4 text-center font-mono text-3xl font-bold tracking-widest text-white placeholder:text-slate-700 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/40"
          value={code}
          onChange={(e) => {
            const typed = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
            setCode(typed.length > 4 ? `${typed.slice(0, 4)}-${typed.slice(4)}` : typed)
          }}
        />
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <BigButton type="submit" disabled={busy || code.length < 9} style={{ width: '100%' }}>Connect</BigButton>
      </form>
    </Shell>
  )
}

// ── Connected ───────────────────────────────────────────────────────────

const ConnectionDot = ({ view }: { view: RunnerView }) => (
  <span className="flex items-center gap-2">
    <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${view.connected === null ? 'bg-slate-500' : view.connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
    {view.connected === null ? 'Connecting…' : view.connected ? 'Connected' : 'No internet'}
  </span>
)

/** What the office should know, under the clock. */
const notices = (view: RunnerView): string[] => {
  const zone = view.schedule?.timezone
  return [
    view.connected === false &&
      `No internet${view.offlineSince && zone ? ` since ${schoolTime(view.offlineSince, zone)}` : '.'} Bells keep ringing from the saved list. Changes made in the office won’t arrive until it’s back.`,
    Math.abs(view.clockOffMin) >= 2 && `This device’s clock is ${plural(Math.abs(view.clockOffMin), 'minute')} off. Bells still ring at the right time.`,
    view.awake === false && 'This browser can’t keep the screen on. Turn off sleep in the device’s settings.',
    view.missed.length > 0 && `Missed today: ${view.missed.map((m) => clock(m.timeMin)).join(', ')}. This device was asleep or its sound was blocked.`,
  ].filter((n): n is string => Boolean(n))
}

const Clock = ({ view }: { view: RunnerView }) => {
  if (!view.now) return null
  const { secOfDay, date } = view.now
  const [time, half] = clock(Math.floor(secOfDay / 60)).split(' ')
  return (
    <div>
      <p className="text-slate-400">{longDate(date)}</p>
      <p className="mt-1 font-display font-semibold leading-none tracking-tight tabular-nums" style={{ fontSize: 'clamp(4.5rem, 17vw, 12rem)' }}>
        {time}
        <span className="ml-3 text-[0.28em] font-medium text-slate-400">{half}</span>
      </p>
    </div>
  )
}

const NextBell = ({ view }: { view: RunnerView }) => {
  const { today, next, now } = view
  if (!today || !now) return null
  const why = quietReason(today.reason, today.title)
  const left = next && next.date === now.date
  return (
    <div className="mt-8">
      {why && <p className="mb-5 text-xl text-slate-300">No bells today. {why}.</p>}
      {next ? (
        <>
          <p className="text-slate-400">Next bell</p>
          <p className="mt-1 font-display text-3xl font-semibold text-teal-300 sm:text-4xl">
            {whenText(next.date, next.bell.timeMin, now.date)}
            {next.bell.label && <span className="text-white"> {next.bell.label}</span>}
          </p>
        </>
      ) : (
        !why && <p className="text-xl text-slate-300">No bells coming up.</p>
      )}
      {left && today.bells.length > 0 && <p className="mt-2 text-slate-400">{plural(today.bells.length, 'bell')} today</p>}
    </div>
  )
}

function Connected({ token }: { token: string }) {
  const [runner] = useState(() => createBellRunner(webBellPlatform()))
  const view = useSyncExternalStore(runner.subscribe, runner.view, runner.view)
  const [dialog, setDialog] = useState<'tips' | 'stop' | 'disconnect' | null>(null)
  const [starting, setStarting] = useState(false)
  const [startFailed, setStartFailed] = useState(false)

  useEffect(() => {
    runner.open()
    const onVisible = () => document.visibilityState === 'visible' && runner.refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      runner.close()
    }
  }, [runner])

  const forget = () => {
    runner.stop()
    runner.close() // an answer still on its way keeps nothing
    forgetBells(webStore)
    setToken(null)
  }
  const start = async () => {
    setStarting(true)
    setStartFailed(false)
    setStartFailed(!(await runner.start()))
    setStarting(false)
  }

  if (view.revoked) {
    return (
      <Shell>
        <h1 className="font-display text-3xl font-semibold">This device was removed in School Bells</h1>
        <p className="mt-3 mb-8 text-slate-300">It no longer rings.</p>
        <BigButton onClick={forget}>Set up again</BigButton>
      </Shell>
    )
  }

  const top = (
    <>
      <span className="min-w-0 truncate">
        <span className="font-semibold text-white">{view.schedule?.schoolName}</span>
        {view.name && <span className="ml-2 text-slate-400">{view.name}</span>}
      </span>
      <ConnectionDot view={view} />
    </>
  )
  const bottom = (
    <>
      <LinkButton onClick={() => setDialog('tips')}>Setting up this device</LinkButton>
      <LinkButton onClick={() => setDialog('disconnect')}>Disconnect this device</LinkButton>
    </>
  )

  let body: React.ReactNode
  if (!view.schedule) {
    body = <p className="text-xl text-slate-300">{view.connected === false ? 'Can’t reach SchoolMule. Check this device’s internet.' : 'Getting your bells…'}</p>
  } else if (view.ringing) {
    body = (
      <div role="status">
        <BellAlertIcon className="mx-auto h-20 w-20 animate-pulse text-teal-300 motion-reduce:animate-none" />
        <p className="mt-4 mb-10 font-display text-5xl font-semibold sm:text-6xl">
          {view.ringing.kind === 'test' ? 'Testing' : view.ringing.label || 'Ringing'}
        </p>
        <BigButton tone="rose" onClick={() => runner.silence()}>Stop</BigButton>
      </div>
    )
  } else if (view.soundBlocked) {
    body = (
      <>
        <h1 className="mb-8 font-display text-3xl font-semibold">This device is blocking sound</h1>
        <BigButton onClick={() => void runner.unblock()}>Tap to turn sound on</BigButton>
      </>
    )
  } else if (!view.running) {
    body = (
      <>
        <Clock view={view} />
        <p className="mt-8 text-xl text-amber-200">Bells are not running.</p>
        <div className="mt-6"><BigButton disabled={starting} onClick={() => void start()}>Start bells</BigButton></div>
        {startFailed && <p role="alert" className="mt-4 text-rose-300">This device won’t play sound. Turn its volume up and try again.</p>}
        <p className="mt-6 max-w-md text-slate-400">Leave this screen open and the device plugged in. Bells ring through whatever this device plays sound on.</p>
      </>
    )
  } else {
    body = (
      <>
        <Clock view={view} />
        <NextBell view={view} />
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <BigButton tone="quiet" onClick={() => runner.test()}>Test bell</BigButton>
          <BigButton tone="quiet" onClick={() => setDialog('stop')}>Stop bells</BigButton>
        </div>
        <div className="mt-8 flex flex-col items-center gap-3">
          {notices(view).map((n) => <Notice key={n}>{n}</Notice>)}
        </div>
      </>
    )
  }

  return (
    <>
      <Shell top={top} bottom={bottom}>{body}</Shell>
      {dialog === 'tips' && <TipsModal onClose={() => setDialog(null)} />}
      {dialog === 'stop' && (
        <AskModal title="Stop bells?" action="Stop bells" body="Nothing will ring on this device until someone taps Start bells." onYes={() => runner.stop()} onClose={() => setDialog(null)} />
      )}
      {dialog === 'disconnect' && (
        <AskModal
          title="Disconnect this device?" action="Disconnect" body="It stops ringing bells, and needs a new code to ring them again."
          onYes={() => {
            void unpairBellDevice(token).catch(() => {})
            forget()
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  )
}

export default function BellScreen() {
  const token = useToken()
  const onlyTab = useOnlyTab()
  if (token === undefined) return <Shell>{null}</Shell>
  if (!onlyTab) {
    return (
      <Shell>
        <h1 className="max-w-xl font-display text-3xl font-semibold">The bell screen is already open in another tab on this device</h1>
        <p className="mt-3 text-slate-300">Close this one: the other rings the bells. If that one closes, this one takes over.</p>
      </Shell>
    )
  }
  return token === null ? <ConnectForm /> : <Connected key={token} token={token} />
}

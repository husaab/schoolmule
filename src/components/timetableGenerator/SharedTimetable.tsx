'use client'
// /timetable/:token: a timetable someone shared from the free generator, to look at and print. By
// class, teacher or room; no login and nothing to change. "Not found" only when the link is gone;
// busy or no connection says so, with Try again (sharedLoad.ts).

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Printer } from 'lucide-react'
import { scheduleGrid, viewChoices } from '@/lib/timetable/grid'
import * as tt from '@/services/timetableService'
import { EXPORT, RESULT, SHARED, TEMPLATE_COPY } from './copy'
import { BTN_LINK, BTN_SECONDARY } from './FlowBar'
import { BODY_FONT } from './check/ui'
import { loadShared, type SharedLoad } from './sharedLoad'
import ExportMenu from './result/ExportMenu'
import { PRINT_CSS } from './result/files'
import ScheduleGrid from './result/ScheduleGrid'
import { PickChips, ViewSwitch, type GridView } from './result/ViewControls'

type Load = { state: 'loading' } | SharedLoad

export default function SharedTimetable({ token }: { token: string }) {
  // Which try this is: Try again asks once more.
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{ key: string; load: SharedLoad } | null>(null)
  const key = `${token}:${attempt}`
  const load: Load = loaded?.key === key ? loaded.load : { state: 'loading' }
  const [view, setView] = useState<GridView>('class')
  const [pick, setPick] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void loadShared(token).then((out) => {
      if (live) setLoaded({ key, load: out })
    })
    return () => {
      live = false
    }
  }, [token, key])

  const shared = load.state === 'ready' ? load.shared : null
  const choices = useMemo(() => (shared ? viewChoices(shared.setup, view) : []), [shared, view])
  const current = choices.find((c) => c.id === pick) ?? choices[0] ?? null
  const model = useMemo(
    () => (shared && current ? scheduleGrid(shared.setup, shared.sessions, view, current.id) : null),
    [shared, view, current],
  )

  if (load.state === 'loading') {
    return <p role="status" className={`${BODY_FONT} mx-auto max-w-6xl px-4 py-16 text-center text-[15px] text-slate-600`}>{SHARED.loading}</p>
  }
  if (!shared) {
    const missing = load.state === 'missing'
    const title = missing ? SHARED.missingTitle : load.state === 'busy' ? SHARED.busyTitle : SHARED.offlineTitle
    const text = missing ? SHARED.missing : load.state === 'busy' ? load.message || SHARED.busy : SHARED.offline
    return (
      <div className={`${BODY_FONT} mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center text-slate-900`}>
        <h1 className="font-display text-2xl font-semibold">{title}</h1>
        <p role={missing ? undefined : 'alert'} className="text-[15px] text-slate-600">{text}</p>
        {missing ? (
          <Link href="/timetable-generator" className={BTN_LINK}>{SHARED.makeYours}</Link>
        ) : (
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={BTN_SECONDARY}>{SHARED.tryAgain}</button>
        )}
      </div>
    )
  }

  const copy = TEMPLATE_COPY[shared.setup.template]
  const by = { class: copy.one.groups, teacher: copy.one.people, room: copy.one.places }[view]
  const title = shared.title || SHARED.title

  return (
    <div className={`${BODY_FONT} mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8 text-slate-900 sm:px-6`}>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="flex flex-col gap-1">
          {shared.schoolName && <span className="text-[15px] font-medium text-slate-600">{shared.schoolName}</span>}
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className={BTN_SECONDARY}>
            <Printer className="size-4" aria-hidden />
            {RESULT.print}
          </button>
          <ExportMenu
            scheduleId=""
            view={view}
            by={by}
            title={title}
            template={shared.setup.template}
            exportFile={async (_id, options) => {
              try {
                const out = await tt.exportBlob('', { ...options, shareToken: token })
                if (tt.isRateLimited(out) || tt.isWorkspaceExpired(out)) return { ok: false, message: out.message }
                return { ok: true, value: out }
              } catch {
                return { ok: false, message: EXPORT.failed }
              }
            }}
          />
        </div>
      </div>

      <section className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-4 sm:p-[18px] print:border-0 print:p-0">
        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <ViewSwitch view={view} copy={copy} onChange={(next) => {
            setView(next)
            setPick(null)
          }} />
        </div>
        <PickChips choices={choices} value={current?.id ?? null} label={RESULT.pick(by)} onChange={setPick} />
        {model && current ? (
          <div data-tt-print="">
            <h2 className="mb-2 font-display text-lg font-semibold">{current.name}</h2>
            <ScheduleGrid model={model} />
          </div>
        ) : (
          <p className="text-[15px] text-slate-600">{RESULT.nobody(copy.labels[view === 'class' ? 'groups' : view === 'teacher' ? 'people' : 'places'])}</p>
        )}
      </section>

      <p className="flex flex-wrap items-center justify-center gap-x-2 text-center text-[13px] text-slate-500 print:hidden">
        {SHARED.made}
        <Link href="/timetable-generator" className="font-medium text-accent underline-offset-4 hover:underline">{SHARED.makeYours}</Link>
      </p>
    </div>
  )
}

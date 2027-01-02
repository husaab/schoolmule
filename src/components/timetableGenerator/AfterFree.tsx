'use client'
// After 3 (free page only): what comes along to SchoolMule and what it adds, with the price, "Move my
// school to SchoolMule" (a request: SchoolMule brings this workspace in, so it comes along) and a
// call, or starting the school now on /start (which starts empty: nothing here comes along). Camps,
// events and leagues aren't schools: they get "Get more timetables" instead. The timetables made stay
// theirs to open, print, download and share either way.
//
// The price is the website's own words and plans (lib/marketing/pricing, lib/billing), never typed
// here. Web only: copy.ts, which the app copies, may not name a price.

import { useState } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import StartLink from '@/components/marketing/StartLink'
import { startingPrice } from '@/lib/billing'
import { FREE_LINE, PRICING_PATH } from '@/lib/marketing/pricing'
import type { TimetableSetup } from '@/lib/timetable/types'
import { trackTimetable } from './analytics'
import { AFTER, countOf, thingOf, type TemplateCopy } from './copy'
import FlowBar, { BTN_LINK, BTN_PRIMARY, BTN_SECONDARY } from './FlowBar'
import type { FlowService } from './flowService'
import { BODY_FONT } from './check/ui'

export interface AfterFreeProps {
  setup: TimetableSetup
  copy: TemplateCopy
  service: FlowService
  /** True once the 3 are made; false when a school opens it from "See what's included". */
  used: boolean
  runsLeft?: number
  schoolName?: string
  /** How many timetables this workspace has. */
  made: number
  onOpenTimetables: () => void
  /** Back to the timetable on screen, when there is one. */
  onBack?: () => void
}

function Ticks({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((t) => (
        <li key={t} className="flex gap-3 text-[15px] leading-snug">
          <Check className="mt-px size-5 flex-none text-accent" strokeWidth={1.8} aria-hidden />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  )
}

export default function AfterFree({ setup, copy, service, used, runsLeft, schoolName, made, onOpenTimetables, onBack }: AfterFreeProps) {
  const school = setup.template === 'school'
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ask = async () => {
    const call = school ? service.moveRequest : service.wantMore
    if (!call || busy) return
    setBusy(true)
    setError(null)
    const out = await call()
    setBusy(false)
    if (!out.ok) return setError(out.message)
    setSent(true)
    if (school) trackTimetable('tt_move_request', setup.template, { timetables: made })
  }

  const groups = countOf(setup.groups.length, copy.one.groups, copy.labels.groups.toLowerCase())
  const people = countOf(setup.people.length, copy.one.people, copy.labels.people.toLowerCase())
  const carry = [
    AFTER.carryWeek,
    AFTER.carryPeople(groups, people),
    ...(setup.rules.length ? [AFTER.carryRules(setup.rules.length)] : []),
    ...(made > 0 ? [AFTER.carryTimetables(made)] : []),
  ]
  const thanks = <p role="status" className="rounded-xl bg-cyan-50 px-4 py-3 text-[15px] font-medium text-cyan-800">{school ? AFTER.moved : AFTER.moreDone}</p>
  const err = <div aria-live="polite">{error && <p role="alert" className="text-sm text-rose-700">{error}</p>}</div>

  return (
    <div className={`${BODY_FONT} flex flex-col gap-6 text-slate-900`}>
      <FlowBar school={schoolName} runsLeft={runsLeft}>
        {onBack && <button type="button" onClick={onBack} className={BTN_SECONDARY}>{AFTER.back(thingOf(setup.template))}</button>}
      </FlowBar>

      {school ? (
        <>
          <div className="flex max-w-3xl flex-col gap-2">
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-[34px]">{used ? AFTER.title : AFTER.browseTitle}</h1>
            <p className="text-base leading-relaxed text-slate-600">{used ? AFTER.lead : AFTER.browseLead}</p>
          </div>
          <div className="flex flex-wrap items-start gap-5">
            <div className="flex min-w-0 flex-[2_1_480px] flex-col gap-5">
              <section className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-5 sm:p-6">
                <h2 className="font-display text-lg font-semibold">{AFTER.carryTitle}</h2>
                <Ticks items={carry} />
              </section>
              <section className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-5 sm:p-6">
                <h2 className="font-display text-lg font-semibold">{AFTER.addsTitle}</h2>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {AFTER.adds.map((a) => (
                    <li key={a.title} className="flex flex-col gap-1">
                      <span className="font-medium">{a.title}</span>
                      <span className="text-sm leading-normal text-slate-600">{a.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            <section className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 rounded-2xl border-2 border-accent bg-white p-5 shadow-[0_12px_32px_rgba(14,116,144,0.12)] sm:p-6">
              <h2 className="text-sm font-medium text-slate-600">{AFTER.planLabel}</h2>
              <div className="flex flex-col gap-1.5">
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-display text-4xl font-bold">{AFTER.from(startingPrice())}</span>
                  <span className="text-sm text-slate-600">{AFTER.perSchool}</span>
                </p>
                <p className="text-sm leading-normal text-slate-700">{FREE_LINE}</p>
                <Link href={PRICING_PATH} className={BTN_LINK}>{AFTER.plans}</Link>
              </div>
              <p className="text-sm leading-normal text-slate-700">{AFTER.setup}</p>
              {sent ? thanks : (
                <button type="button" onClick={() => void ask()} disabled={busy} className={`${BTN_PRIMARY} min-h-12`}>
                  {busy ? AFTER.moving : AFTER.move}
                </button>
              )}
              <Link href="/demo" className={`${BTN_SECONDARY} min-h-12`}>{AFTER.call}</Link>
              {err}
              <div className="flex flex-col gap-2 border-t border-line pt-4">
                <h3 className="font-display text-base font-semibold">{AFTER.startTitle}</h3>
                <p className="text-sm leading-normal text-slate-600">{AFTER.startText}</p>
                <StartLink from="timetable_generator" variant="plain" className={`${BTN_SECONDARY} min-h-12`}>{AFTER.start}</StartLink>
              </div>
            </section>
          </div>
          {used && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-fill p-5">
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-lg font-semibold">{AFTER.onlyTitle}</h2>
                <p className="text-[15px] text-slate-600">{AFTER.onlyText}</p>
              </div>
              <button type="button" onClick={onOpenTimetables} className={BTN_SECONDARY}>{AFTER.open(thingOf(setup.template))}</button>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="flex max-w-3xl flex-col gap-2">
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-[34px]">{AFTER.moreTitle}</h1>
            <p className="text-base leading-relaxed text-slate-600">{AFTER.moreLead}</p>
          </div>
          <section className="flex max-w-2xl flex-col gap-3.5 rounded-2xl border border-line bg-white p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold">{AFTER.keptTitle}</h2>
            <Ticks items={[AFTER.keptSetup, ...(made > 0 ? [AFTER.keptSchedules(made)] : [])]} />
            {sent ? thanks : (
              <button type="button" onClick={() => void ask()} disabled={busy} className={`${BTN_PRIMARY} min-h-12 self-start`}>
                {busy ? AFTER.moving : AFTER.more}
              </button>
            )}
            {err}
          </section>
          <section className="flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-fill p-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg font-semibold">{AFTER.onlyTitleOther}</h2>
              <p className="text-[15px] text-slate-600">{AFTER.onlyTextOther}</p>
            </div>
            <button type="button" onClick={onOpenTimetables} className={BTN_SECONDARY}>{AFTER.open(thingOf(setup.template))}</button>
          </section>
        </>
      )}
    </div>
  )
}

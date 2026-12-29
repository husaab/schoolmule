'use client'

// Prepare next term: every term has its own classes and gradebooks, and making
// a term active moves nothing. This compares a term with the one before it,
// lists what it is missing, and adds what the admin leaves ticked. The earlier
// term is never changed, and no term is made active here.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowLeftIcon, CalendarDaysIcon, CheckCircleIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter } from '@/components/shared/modalKit'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD, headerBack, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import { DecisionRow, GradeSection, NoteRow, WhatHappens } from '@/components/nextTerm/NextTermParts'
import {
  START_CHOICE, buildRequest, confirmLines, count, extraDecisions, gradeBlocks, gradebooksToFill, hasChanges, longDay, matchingGradesLine,
  onlyInNextNotes, resultLine, teacherDecisions, totalsOf, withFlip, type NextTermChoice,
} from '@/lib/nextTerm'
import { torontoDateKey } from '@/lib/studentAccounts'
import { applyNextTerm, getNextTermPreview } from '@/services/termService'
import type { NextTermInfo, NextTermPreview, NextTermReason, NextTermResult } from '@/services/types/nextTerm'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'

const SETTINGS = '/admin-panel/school-settings'
const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : "The terms couldn't be compared.")

const NOTHING: Record<NextTermReason, { title: string; body: string }> = {
  no_active_term: { title: 'No term is active', body: 'Set the current term to Active in School settings, then come back.' },
  no_next_term: { title: 'There is no next term yet', body: 'Add it under Academic Terms in School settings, then come back.' },
  first_term: { title: 'This is the first term of the year', body: 'There is no earlier term to copy from. To bring classes over from last year, use New school year in School settings.' },
}

export default function NextTermPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <Suspense fallback={<div className="flex justify-center py-24"><Spinner size="lg" /></div>}>
          <NextTerm />
        </Suspense>
      </main>
    </>
  )
}

function NextTerm() {
  const toTermId = useSearchParams().get('to')
  const yearId = useSchoolYearStore((s) => s.selectedYearId)
  const [preview, setPreview] = useState<NextTermPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [choice, setChoice] = useState<NextTermChoice>(START_CHOICE)
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)
  const [done, setDone] = useState<{ result: NextTermResult; to: NextTermInfo; from: NextTermInfo } | null>(null)

  const ticket = useRef(0)
  const load = useCallback(async () => {
    const mine = ++ticket.current
    setError(null)
    setPreview(null)
    setDone(null)
    try {
      const { data } = await getNextTermPreview(toTermId)
      if (mine !== ticket.current) return
      setPreview(data)
      setChoice(START_CHOICE)
      const [first] = data.plan ? gradeBlocks(data.plan) : []
      setOpen(new Set(first ? [first.key] : []))
    } catch (err) {
      if (mine === ticket.current) setError(messageOf(err))
    }
  }, [toTermId])
  useEffect(() => {
    void load()
  }, [load, yearId])

  const view = useMemo(() => {
    if (!preview?.plan || !preview.from || !preview.to) return null
    const { plan, from, to } = preview
    const blocks = gradeBlocks(plan)
    return {
      plan, from, to, blocks,
      teachers: teacherDecisions(plan, from, to),
      extras: extraDecisions(plan, from, to),
      notes: onlyInNextNotes(plan, from, to),
      matching: matchingGradesLine(plan, blocks, from.name),
    }
  }, [preview])
  const totals = preview ? totalsOf(preview, choice) : null
  const ready = !!totals && hasChanges(totals)

  const flip = (keys: string[], on: boolean) =>
    setChoice((c) => ({ ...c, off: keys.reduce((set, key) => withFlip(set, key, !on), c.off) }))

  const apply = async () => {
    const body = preview && buildRequest(preview, choice)
    if (!body || !view) return
    setBusy(true)
    setApplyError(null)
    try {
      const { data } = await applyNextTerm(body)
      setDone({ result: data, from: view.from, to: view.to })
      setConfirming(false)
      window.scrollTo({ top: 0 })
    } catch (err) {
      setApplyError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  const title = `Prepare ${preview?.to?.name ?? 'next term'}`
  const ask = () => {
    setApplyError(null)
    setConfirming(true)
  }
  const header = (
    <PageHeader
      title={title}
      meta={view ? `From ${view.from.name} · ${view.to.startDate > torontoDateKey(new Date()) ? 'starts' : 'started'} ${longDay(view.to.startDate)}` : undefined}
      back={<Link href={SETTINGS} className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> School Settings</Link>}
      primary={view && !done ? <button type="button" onClick={ask} disabled={!ready} className={headerPrimary}>{title}</button> : undefined}
    />
  )

  if (error) {
    return (
      <>
        {header}
        <div className={PAGE_BODY}>
          <div className="rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
            {error}{' '}
            <button type="button" onClick={() => void load()} className="cursor-pointer font-medium text-accent-strong hover:underline">Try again</button>
          </div>
        </div>
      </>
    )
  }
  if (!preview) return <>{header}<div className="flex justify-center py-24"><Spinner size="lg" /></div></>

  if (done) {
    return (
      <>
        {header}
        <div className={`${PAGE_BODY} max-w-2xl space-y-5`}>
          <div role="status" className="flex items-start gap-3">
            <CheckCircleIcon className="h-8 w-8 shrink-0 text-emerald-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">{done.to.name} is ready</h2>
              <p className="text-sm text-slate-600">{resultLine(done.result)}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-line px-5 py-4 text-sm">
            <p className="font-semibold text-slate-900">{done.to.isActive ? 'Teachers see these classes now' : `Teachers still see ${done.from.name}`}</p>
            <p className="mt-1 text-slate-600">
              {done.to.isActive
                ? `${done.to.name} is the active term. ${done.from.name} is still there under the term filter, with its marks.`
                : `On ${longDay(done.to.startDate)}, set ${done.to.name} to Active in School Settings. If classes change before then, come back here: only what is new will show.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={SETTINGS} className={headerPrimary}>Back to School Settings</Link>
            <button type="button" onClick={() => void load()} className={headerButton}>Check again</button>
          </div>
        </div>
      </>
    )
  }

  if (!view || !totals) {
    const why = NOTHING[preview.reason ?? 'no_next_term']
    return (
      <>
        {header}
        <div className={PAGE_BODY}>
          <EmptyState icon={CalendarDaysIcon} title={why.title} description={why.body} action={<Link href={SETTINGS} className={headerPrimary}>Open School Settings</Link>} />
        </div>
      </>
    )
  }

  const { plan, from, to, blocks, teachers, extras, notes, matching } = view
  const decisions = [...teachers, ...extras.ask]
  const fillable = plan.emptyGradebooks.length + plan.newClasses.filter((c) => c.hasAssessments).length
  const same = blocks.length === 0 && decisions.length === 0
  // What only the next term has. Questions go above the additions, plain notes below them.
  const asides = (decisions.length > 0 || extras.stay.length > 0 || notes.length > 0) && (
    <section>
      <h2 className="mb-2.5 font-display text-lg font-semibold text-slate-900">{decisions.length ? 'You decide' : `Only in ${to.name}`}</h2>
      <div className={`divide-y rounded-2xl border ${decisions.length ? 'divide-amber-200/70 border-amber-200 bg-amber-50' : 'divide-line border-line'}`}>
        {decisions.map((d) => (
          <DecisionRow
            key={d.key}
            decision={d}
            changed={choice.change.has(d.key)}
            onChange={(on) => setChoice((c) => ({ ...c, change: withFlip(c.change, d.key, on) }))}
          />
        ))}
        {extras.stay.map((line) => <NoteRow key={line} body={line} />)}
        {notes.map((n) => <NoteRow key={n.key} title={n.title} body={n.body} />)}
      </div>
    </section>
  )

  return (
    <>
      {header}
      <div className={PAGE_BODY}>
        <p className={PAGE_LEAD}>
          {same
            ? plan.fromCount === 0
              ? `${from.name} has no classes yet, so there is nothing to copy.`
              : `${to.name} already has every class, student and teacher ${from.name} has.`
            : plan.toCount === 0
              ? `${to.name} has no classes yet. These are ${from.name}'s, with the students in them today.`
              : `${to.name} already has ${count(plan.toCount, 'class', 'classes')}. Here is what's different from ${from.name}.`}{' '}
          {!same && `Nothing changes until you press ${title}, and ${from.name} stays as it is.`}
        </p>

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="min-w-0 space-y-8">
            {decisions.length > 0 && asides}
            {blocks.length > 0 && (
              <section>
                <h2 className="font-display text-lg font-semibold text-slate-900">To add</h2>
                <p className="mb-1.5 text-sm text-slate-500">Untick anything you don&apos;t want.</p>
                <div className="border-t border-line">
                  {blocks.map((b) => (
                    <GradeSection
                      key={b.key}
                      block={b}
                      open={open.has(b.key)}
                      onToggle={() => setOpen((o) => withFlip(o, b.key, !o.has(b.key)))}
                      off={choice.off}
                      onFlip={flip}
                    />
                  ))}
                </div>
                {matching && <p className="pt-3 text-sm text-slate-500">{matching}</p>}
              </section>
            )}
            {decisions.length === 0 && asides}
          </div>

          <WhatHappens totals={totals} plan={plan}>
            {fillable > 0 && (
              <label className="mt-4 flex cursor-pointer items-start gap-3 border-t border-slate-300/70 pt-4 text-sm">
                <input
                  type="checkbox"
                  checked={choice.copyAssessments}
                  onChange={(e) => setChoice((c) => ({ ...c, copyAssessments: e.target.checked }))}
                  className="mt-px h-[18px] w-[18px] shrink-0 cursor-pointer rounded border-slate-300 accent-cyan-600"
                />
                <span>
                  <span className="font-semibold text-slate-900">Copy {from.name}&apos;s assessments</span>
                  <span className="mt-0.5 block text-slate-600">
                    Names and weights only, no marks or dates, into {count(gradebooksToFill(plan, choice), 'empty gradebook')}. Teachers can change them.
                  </span>
                </span>
              </label>
            )}
            <p className="mt-4 border-t border-slate-300/70 pt-4 text-sm text-slate-600">
              {to.isActive ? `${to.name} is active, so teachers and parents see changes right away.` : `Teachers and parents keep seeing ${from.name} until you set ${to.name} to Active.`}
            </p>
            <button type="button" onClick={ask} disabled={!ready} className={`${headerPrimary} mt-4 w-full lg:hidden`}>{title}</button>
          </WhatHappens>
        </div>
      </div>

      <Modal isOpen={confirming} onClose={() => !busy && setConfirming(false)} title={`${title}?`} size="md" closeOnEscape>
        <ModalBody>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            {confirmLines(preview, choice).map((line) => <li key={line}>{line}</li>)}
          </ul>
          {applyError && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{applyError}</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={() => void apply()} loading={busy}>{title}</Button>
        </ModalFooter>
      </Modal>
    </>
  )
}

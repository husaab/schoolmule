'use client'

// Prepare next term: every term has its own classes and gradebooks, and making
// a term active moves nothing. This compares a term with the one before it,
// lists what it is missing, and adds what the admin leaves ticked. The earlier
// term is never changed, and no term is made active here.

import { Suspense, useState, type ReactNode } from 'react'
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
import { CHECK, DecisionRow, GradeSection, NoteRow, WhatHappens } from '@/components/nextTerm/NextTermParts'
import { useLoad } from '@/hooks/useLoad'
import {
  START_CHOICE, afterwards, assessmentsNote, buildRequest, confirmLines, gradebooksToFill, hasChanges, nothingToCompare, prepareTitle, resultLine,
  termsLine, totalsOf, viewOf, withFlip, type NextTermChoice, type NextTermView,
} from '@/lib/nextTerm'
import { torontoDateKey } from '@/lib/studentAccounts'
import { applyNextTerm, getNextTermPreview } from '@/services/termService'
import type { NextTermPreview, NextTermResult } from '@/services/types/nextTerm'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'

const SETTINGS = '/admin-panel/school-settings'

export default function NextTermPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <Suspense fallback={<Waiting />}>
          <NextTerm />
        </Suspense>
      </main>
    </>
  )
}

const Waiting = () => <div className="flex justify-center py-24"><Spinner size="lg" /></div>

function Header({ title, meta, primary }: { title: string; meta?: string; primary?: ReactNode }) {
  return (
    <PageHeader
      title={title}
      meta={meta}
      back={<Link href={SETTINGS} className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> School Settings</Link>}
      primary={primary}
    />
  )
}

function NextTerm() {
  const to = useSearchParams().get('to')
  const yearId = useSchoolYearStore((s) => s.selectedYearId)
  const [round, setRound] = useState(0)
  // A new scope is a fresh page: nothing picked against the old answer survives.
  const scope = `${yearId}:${to ?? ''}:${round}`
  const { data: preview, error, loading, reload } = useLoad(scope, () => getNextTermPreview(to).then((r) => r.data))
  const view = preview ? viewOf(preview) : null
  if (preview && view) return <Compare key={scope} preview={preview} view={view} onCheckAgain={() => setRound((n) => n + 1)} />

  const nothing = preview ? nothingToCompare(preview.reason) : null
  return (
    <>
      <Header title={prepareTitle(preview)} />
      <div className={PAGE_BODY}>
        {nothing ? (
          <EmptyState icon={CalendarDaysIcon} title={nothing.title} description={nothing.body} action={<Link href={SETTINGS} className={headerPrimary}>Open School Settings</Link>} />
        ) : error && !loading ? (
          <div className="rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
            {error.message}{' '}
            <button type="button" onClick={reload} className="cursor-pointer font-medium text-accent-strong hover:underline">Try again</button>
          </div>
        ) : (
          <Waiting />
        )}
      </div>
    </>
  )
}

function Compare({ preview, view, onCheckAgain }: { preview: NextTermPreview; view: NextTermView; onCheckAgain: () => void }) {
  const { from, to, plan, blocks, decisions, notes } = view
  const [choice, setChoice] = useState<NextTermChoice>(START_CHOICE)
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(blocks.slice(0, 1).map((b) => b.key)))
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<NextTermResult | null>(null)

  const title = prepareTitle(preview)
  const today = torontoDateKey(new Date())
  const meta = termsLine(from, to, today)
  const totals = totalsOf(preview, choice)
  const ready = hasChanges(totals)
  const flip = (keys: string[], on: boolean) => setChoice((c) => ({ ...c, off: keys.reduce((set, key) => withFlip(set, key, !on), c.off) }))
  const ask = () => {
    setError(null)
    setConfirming(true)
  }
  const apply = async () => {
    const body = buildRequest(preview, choice)
    if (!body) return
    setBusy(true)
    setError(null)
    try {
      setResult((await applyNextTerm(body)).data)
      setConfirming(false)
      window.scrollTo({ top: 0 })
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "The changes couldn't be made.")
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    const next = afterwards(from, to, today)
    return (
      <>
        <Header title={title} meta={meta} />
        <div className={`${PAGE_BODY} max-w-2xl space-y-5`}>
          <div role="status" className="flex items-start gap-3">
            <CheckCircleIcon className="h-8 w-8 shrink-0 text-emerald-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">{to.name} is ready</h2>
              <p className="text-sm text-slate-600">{resultLine(result)}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-line px-5 py-4 text-sm">
            <p className="font-semibold text-slate-900">{next.title}</p>
            <p className="mt-1 text-slate-600">{next.body}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={SETTINGS} className={headerPrimary}>Back to School Settings</Link>
            <button type="button" onClick={onCheckAgain} className={headerButton}>Check again</button>
          </div>
        </div>
      </>
    )
  }

  // Questions go above the additions; what is only told goes below them.
  const asides = decisions.length + notes.length > 0 && (
    <section>
      <h2 className="mb-2.5 font-display text-lg font-semibold text-slate-900">{decisions.length ? 'You decide' : 'Stays as it is'}</h2>
      <div className={`divide-y rounded-2xl border ${decisions.length ? 'divide-amber-200/70 border-amber-200 bg-amber-50' : 'divide-line border-line'}`}>
        {decisions.map((d) => (
          <DecisionRow
            key={d.key}
            decision={d}
            changed={choice.change.has(d.key)}
            onChange={(on) => setChoice((c) => ({ ...c, change: withFlip(c.change, d.key, on) }))}
          />
        ))}
        {notes.map((n) => <NoteRow key={n.key} title={n.title} body={n.body} />)}
      </div>
    </section>
  )

  return (
    <>
      <Header title={title} meta={meta} primary={<button type="button" onClick={ask} disabled={!ready} className={headerPrimary}>{title}</button>} />
      <div className={PAGE_BODY}>
        <p className={PAGE_LEAD}>{view.lead}</p>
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
                {view.matching && <p className="pt-3 text-sm text-slate-500">{view.matching}</p>}
              </section>
            )}
            {decisions.length === 0 && asides}
          </div>

          <WhatHappens totals={totals} plan={plan}>
            {gradebooksToFill(plan, choice) > 0 && (
              <label className="mt-4 flex cursor-pointer items-start gap-3 border-t border-slate-300/70 pt-4 text-sm">
                <input type="checkbox" checked={choice.copyAssessments} onChange={(e) => setChoice((c) => ({ ...c, copyAssessments: e.target.checked }))} className={`mt-px ${CHECK}`} />
                <span>
                  <span className="font-semibold text-slate-900">Copy {from.name}&apos;s assessments</span>
                  <span className="mt-0.5 block text-slate-600">{assessmentsNote(plan, choice)}</span>
                </span>
              </label>
            )}
            <p className="mt-4 border-t border-slate-300/70 pt-4 text-sm text-slate-600">{view.audience}</p>
            <button type="button" onClick={ask} disabled={!ready} className={`${headerPrimary} mt-4 w-full lg:hidden`}>{title}</button>
          </WhatHappens>
        </div>
      </div>

      <Modal isOpen={confirming} onClose={() => !busy && setConfirming(false)} title={`${title}?`} size="md" closeOnEscape>
        <ModalBody>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            {confirmLines(preview, choice).map((line) => <li key={line}>{line}</li>)}
          </ul>
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={() => void apply()} loading={busy}>{title}</Button>
        </ModalFooter>
      </Modal>
    </>
  )
}

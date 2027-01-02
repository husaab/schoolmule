'use client'

// Finance → Tuition → Statements (finance permission). Every family gets a PDF
// saying what it owes for a period (a month, a run of months, a term, the
// whole year) or that it is paid in full, emailed to its addresses.
//
//   New statements  pick the period and who; the review list shows each
//                   family's statement from the Tuition grid's own numbers;
//                   preview any family (the server's PDF and the email), send
//                   a test to yourself, then Send. The send carries what was
//                   reviewed; if a sync changed a family since, the server
//                   refuses (STALE) and the list refreshes those families.
//   History         each send with its families, the PDF as sent, Retry,
//                   Resend, Cancel and Remove.
//
// The server makes every PDF; the page only shows them.

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowPathIcon,
  Cog6ToothIcon,
  ExclamationTriangleIcon,
  LinkIcon,
  PaperAirplaneIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import EmptyState from '@/components/ui/EmptyState'
import Modal from '@/components/shared/modal'
import Segmented from '@/components/shared/Segmented'
import { Button, ConfirmBody, Field, ModalBody, ModalFooter, ModalHeader, inputClass, textareaClass } from '@/components/shared/modalKit'
import PageHeader, { PAGE, PAGE_BODY, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import HeaderBack from '@/components/shell/HeaderBack'
import { useUserStore } from '@/store/useUserStore'
import { useSchoolYearStore, useYearStoreHydrated } from '@/store/useSchoolYearStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { can } from '@/lib/permissions'
import { isApiError } from '@/services/apiClient'
import { getSyncStatus, syncNow } from '@/services/financeService'
import { getStatementSetup, reviewStatements, sendStatements } from '@/services/tuitionStatementsService'
import type {
  StaleStatementsData,
  StatementReview,
  StatementScope,
  StatementSettings,
  StatementSetup,
} from '@/services/types/tuitionStatements'
import {
  PLACEHOLDERS,
  SCOPES,
  confirmLine,
  confirmTitle,
  initialPeriod,
  matchesFilter,
  matchesSearch,
  periodLabel,
  reviewedFamilies,
  scopeSelection,
  selectionSummary,
  templateProblem,
  type StatementFilter,
} from '@/lib/tuitionStatements'
import { errorMessage, formatDateTime, relativeTime } from '@/components/finance/format'
import PeriodPicker from '@/components/finance/statements/PeriodPicker'
import StatementList from '@/components/finance/statements/StatementList'
import StatementPreviewModal from '@/components/finance/statements/StatementPreviewModal'
import StatementDelivery from '@/components/finance/statements/StatementDelivery'
import StatementHistory from '@/components/finance/statements/StatementHistory'
import StatementSettingsModal from '@/components/finance/statements/StatementSettingsModal'
import { card, linkButton, quietButton } from '@/components/finance/statements/statementsUi'

type Tab = 'new' | 'history'
const TABS: { id: Tab; label: string }[] = [
  { id: 'new', label: 'New statements' },
  { id: 'history', label: 'History' },
]

function StatementsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tab: Tab = searchParams.get('tab') === 'history' ? 'history' : 'new'
  const setTab = (t: Tab) => router.replace(t === 'history' ? '/finance/tuition/statements?tab=history' : '/finance/tuition/statements', { scroll: false })

  const user = useUserStore((s) => s.user)
  const yearHydrated = useYearStoreHydrated()
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const showNotification = useNotificationStore((s) => s.showNotification)
  const ready = yearHydrated && !!user.id && can(user, 'finance')

  const [setup, setSetup] = useState<StatementSetup | null>(null)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [period, setPeriod] = useState<{ from: string; to: string; includeEarlier: boolean } | null>(null)
  const [review, setReview] = useState<StatementReview | null>(null)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [loadingReview, setLoadingReview] = useState(false)
  const [scope, setScope] = useState<StatementScope>('all')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState<StatementFilter>('all')
  const [query, setQuery] = useState('')
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  const [words, setWords] = useState<{ subject: string; body: string } | null>(null)
  const [editingMessage, setEditingMessage] = useState(false)
  const [saveAsDefault, setSaveAsDefault] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [activeRunId, setActiveRunId] = useState<string | null>(null)
  const [changed, setChanged] = useState<Set<string>>(new Set())
  const [syncing, setSyncing] = useState(false)
  const [historyVersion, setHistoryVersion] = useState(0)

  // ── Setup: the year's months, terms, words and sync state ───────────────
  const loadSetup = useCallback(async () => {
    try {
      const res = await getStatementSetup()
      setSetup(res.data)
      setSetupError(null)
      return res.data
    } catch (err) {
      setSetupError(errorMessage(err, 'Could not load statements'))
      return null
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    setSetup(null)
    setReview(null)
    setPeriod(null)
    setActiveRunId(null)
    void loadSetup().then((s) => {
      if (!s) return
      const start = initialPeriod(s.year.months, s.currentMonth, s.lastPeriod)
      if (start) setPeriod({ ...start, includeEarlier: Boolean(s.lastPeriod?.includeEarlier && s.lastPeriod.from === start.from && s.lastPeriod.to === start.to) })
      setWords({ subject: s.settings.subject, body: s.settings.body })
    })
  }, [ready, selectedYearId, loadSetup])

  // ── The review list, again whenever the period changes ──────────────────
  const reqId = useRef(0)
  const loadReview = useCallback(async (p: { from: string; to: string; includeEarlier: boolean }) => {
    const id = ++reqId.current
    setLoadingReview(true)
    setReviewError(null)
    try {
      const res = await reviewStatements(p)
      if (id !== reqId.current) return null
      setReview(res.data)
      return res.data
    } catch (err) {
      if (id !== reqId.current) return null
      setReviewError(errorMessage(err, 'Could not load the statements'))
      return null
    } finally {
      if (id === reqId.current) setLoadingReview(false)
    }
  }, [])

  const connected = setup?.sync.connected ?? false
  useEffect(() => {
    if (!period || !connected) return
    setChanged(new Set())
    void loadReview(period)
  }, [period, connected, loadReview])

  const rows = useMemo(() => review?.rows ?? [], [review])
  const selected = useMemo(() => scopeSelection(rows, scope, picked), [rows, scope, picked])
  const visible = useMemo(() => rows.filter((r) => matchesFilter(r, filter) && matchesSearch(r, query)), [rows, filter, query])
  const summary = useMemo(() => selectionSummary(rows, selected), [rows, selected])
  const label = period ? periodLabel(period.from, period.to) : ''
  const wordsProblem = words ? templateProblem(words) : null
  const wordsEdited = !!(words && setup && (words.subject !== setup.settings.subject || words.body !== setup.settings.body))

  const toggle = (familyId: string) => {
    const next = new Set(selected)
    if (next.has(familyId)) next.delete(familyId)
    else next.add(familyId)
    setPicked(next)
    setScope('picked')
  }
  const selectAll = () => {
    const next = new Set(selected)
    for (const r of visible) if (r.sendable) next.add(r.familyId)
    setPicked(next)
    setScope('picked')
  }
  const selectNone = () => {
    setPicked(new Set())
    setScope('picked')
  }

  // ── Sync now (the page warns when the last sync is over a day old) ──────
  const runSync = async () => {
    setSyncing(true)
    try {
      await syncNow()
      const started = Date.now()
      // Follow the queue until the sync is done (at most 3 minutes).
      while (Date.now() - started < 180_000) {
        await new Promise((r) => setTimeout(r, 4000))
        const res = await getSyncStatus()
        if (!res.data.pendingSync) break
      }
      const s = await loadSetup()
      if (s && period) await loadReview(period)
      showNotification('Synced with QuickBooks', 'success')
    } catch (err) {
      showNotification(errorMessage(err, 'Could not sync with QuickBooks'), 'error')
    } finally {
      setSyncing(false)
    }
  }

  // ── Send ────────────────────────────────────────────────────────────────
  const send = async () => {
    if (!period || !review || !words) return
    setSending(true)
    try {
      const res = await sendStatements({
        ...period,
        families: reviewedFamilies(rows, selected),
        scope,
        ...(wordsEdited ? { subject: words.subject, body: words.body, saveAsDefault } : {}),
      })
      setConfirmOpen(false)
      setActiveRunId(res.data.runId)
      setHistoryVersion((n) => n + 1)
      showNotification(`Sending ${res.data.familyCount} statement${res.data.familyCount === 1 ? '' : 's'}`, 'success')
      if (wordsEdited && saveAsDefault) void loadSetup()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setConfirmOpen(false)
      if (isApiError(err) && err.code === 'STALE') {
        const data = err.data as StaleStatementsData | null
        const ids = new Set((data?.families ?? []).map((f) => f.familyId))
        showNotification(err.message, 'error')
        await loadReview(period)
        setChanged(ids)
      } else {
        showNotification(errorMessage(err, 'Could not send the statements'), 'error')
      }
    } finally {
      setSending(false)
    }
  }

  const onSettingsSaved = (next: StatementSettings) => {
    setSetup((s) => (s ? { ...s, settings: next } : s))
    if (!wordsEdited) setWords({ subject: next.subject, body: next.body })
  }

  // ── Render ──────────────────────────────────────────────────────────────
  const meta = setup ? setup.year.label : undefined
  const canSend = tab === 'new' && connected && summary.count > 0 && !wordsProblem && !loadingReview

  const body = () => {
    if (setupError) {
      return (
        <EmptyState
          icon={ExclamationTriangleIcon}
          iconClassName="text-rose-300"
          title="Could not load statements"
          description={setupError}
          action={<button type="button" className={quietButton} onClick={() => void loadSetup()}>Try again</button>}
        />
      )
    }
    if (!setup || !period || !words) {
      return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />)}</div>
    }
    if (tab === 'history') return <StatementHistory version={historyVersion} />
    if (!setup.sync.connected) {
      return (
        <div className={`${card} p-6`}>
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><LinkIcon className="h-5 w-5" /></div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">Connect QuickBooks first</h2>
              <p className="mt-1 max-w-[60ch] text-sm text-slate-600">
                Statements read each family&apos;s invoices and payments from QuickBooks, the same numbers as the Tuition page. Connect QuickBooks there, let the first sync finish, then come back.
              </p>
              <Link href="/finance/tuition" className={`${headerPrimary} mt-4`}>Go to the QuickBooks connection</Link>
            </div>
          </div>
        </div>
      )
    }
    return (
      <div className="space-y-5">
        {activeRunId && (
          <section className={`${card} p-5`} aria-label="Sending">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-slate-900">Sent for {label}</h2>
              <button type="button" className={`${linkButton} ml-auto`} onClick={() => setTab('history')}>See in History</button>
              <button type="button" className={linkButton} onClick={() => { setActiveRunId(null); if (period) void loadReview(period) }}>Close</button>
            </div>
            <StatementDelivery runId={activeRunId} onChanged={() => setHistoryVersion((n) => n + 1)} />
          </section>
        )}

        {setup.sync.stale && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
            <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-600" aria-hidden />
            <p className="min-w-0 flex-1 text-sm text-amber-900">
              {setup.sync.lastSuccessAt
                ? `The last sync with QuickBooks was ${relativeTime(setup.sync.lastSuccessAt, Date.now())}. Sync now so the statements show the latest payments.`
                : 'QuickBooks hasn\u2019t synced yet. Sync now so the statements show the latest payments.'}
            </p>
            <button type="button" className={quietButton} onClick={() => void runSync()} disabled={syncing}>
              <ArrowPathIcon className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          </div>
        )}

        <section className={`${card} p-5`} aria-label="Period">
          <div className="mb-4 flex flex-wrap items-baseline gap-x-3">
            <h2 className="font-display text-lg font-semibold text-slate-900">Period</h2>
            {review?.asOf && (
              <p className="text-sm text-slate-500">
                Balances as of {formatDateTime(review.asOf)}
                {!setup.sync.stale && (
                  <button type="button" className={`${linkButton} ml-2`} onClick={() => void runSync()} disabled={syncing}>{syncing ? 'Syncing…' : 'Sync now'}</button>
                )}
              </p>
            )}
          </div>
          <PeriodPicker
            months={setup.year.months}
            currentMonth={setup.currentMonth}
            terms={setup.terms}
            from={period.from}
            to={period.to}
            includeEarlier={period.includeEarlier}
            onChange={setPeriod}
          />
        </section>

        <section className={`${card} p-5`} aria-label="Families and message">
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900">Who gets one</h2>
              {/* Four choices don't fit a phone's width side by side: they scroll there. */}
              <div className="-mx-1 mt-3 overflow-x-auto px-1">
                <Segmented label="Families" options={SCOPES} value={scope} onChange={(s) => { if (s === 'picked') setPicked(new Set(selected)); setScope(s) }} className="w-full min-w-max max-w-lg" />
              </div>
              <p className="mt-2 text-sm text-slate-500">
                {scope === 'picked' ? 'Tick the families below.' : 'Every family in the list with something to show and an email address.'}
                {' '}Families with no email can still be previewed and downloaded.
              </p>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 className="font-display text-lg font-semibold text-slate-900">Message</h2>
                <button type="button" className={`${linkButton} ml-auto inline-flex items-center gap-1`} onClick={() => setEditingMessage((v) => !v)}>
                  <PencilSquareIcon className="h-4 w-4" aria-hidden /> {editingMessage ? 'Done' : 'Edit for this send'}
                </button>
                <button type="button" className={`${linkButton} inline-flex items-center gap-1`} onClick={() => setSettingsOpen(true)}>
                  <Cog6ToothIcon className="h-4 w-4" aria-hidden /> Settings
                </button>
              </div>
              {!editingMessage ? (
                <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                  <p className="font-medium text-slate-900">{words.subject}</p>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-slate-600">{words.body}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    PDF attached · Replies go to {setup.settings.contactEmail || 'the school'}{wordsEdited ? ' · Edited for this send' : ''}
                  </p>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <Field label="Subject" htmlFor="msg-subject">
                    <input id="msg-subject" className={inputClass} value={words.subject} maxLength={200} onChange={(e) => setWords({ ...words, subject: e.target.value })} />
                  </Field>
                  <Field label="Message" htmlFor="msg-body" hint={`You can use ${PLACEHOLDERS.join(', ')}. Preview a family to see it filled in.`}>
                    <textarea id="msg-body" rows={8} className={textareaClass} value={words.body} maxLength={5000} onChange={(e) => setWords({ ...words, body: e.target.value })} />
                  </Field>
                  {wordsProblem && <p className="text-sm text-rose-600">{wordsProblem}</p>}
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-accent focus:ring-accent" checked={saveAsDefault} onChange={(e) => setSaveAsDefault(e.target.checked)} disabled={!wordsEdited} />
                      Save as the default for next time
                    </label>
                    {wordsEdited && (
                      <button type="button" className={`${linkButton} ml-auto`} onClick={() => setWords({ subject: setup.settings.subject, body: setup.settings.body })}>Undo changes</button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {reviewError && (
          <div className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <span className="flex-1">{reviewError}</span>
            <button type="button" className={quietButton} onClick={() => void loadReview(period)}>Try again</button>
          </div>
        )}

        {review && (
          <StatementList
            rows={rows}
            visible={visible}
            totals={review.totals}
            filter={filter}
            onFilter={setFilter}
            query={query}
            onQuery={setQuery}
            selected={selected}
            onToggle={toggle}
            onSelectAll={selectAll}
            onSelectNone={selectNone}
            onPreview={(familyId) => setPreviewIndex(visible.findIndex((r) => r.familyId === familyId))}
            changed={changed}
            loading={loadingReview}
          />
        )}
        {!review && loadingReview && <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />}

        <StatementPreviewModal rows={visible} index={previewIndex} onIndex={setPreviewIndex} period={period} words={words} />
      </div>
    )
  }

  const sendButton = canSend || (tab === 'new' && connected) ? (
    <button type="button" className={headerPrimary} disabled={!canSend} onClick={() => setConfirmOpen(true)}>
      <PaperAirplaneIcon className="h-4 w-4" />
      {summary.count ? `Send ${summary.count} statement${summary.count === 1 ? '' : 's'}` : 'Send statements'}
    </button>
  ) : null

  const alreadySent = rows.filter((r) => selected.has(r.familyId) && r.flags.some((f) => f.code === 'ALREADY_SENT')).length

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader
          title="Tuition statements"
          meta={meta}
          back={<HeaderBack href="/finance/tuition">Tuition</HeaderBack>}
          actions={setup && (
            <button type="button" className={headerButton} onClick={() => setSettingsOpen(true)}>
              <Cog6ToothIcon className="h-4 w-4" /> Settings
            </button>
          )}
          primary={sendButton}
        >
          <div className="pb-3">
            <Segmented label="Statements" options={TABS} value={tab} onChange={setTab} />
          </div>
        </PageHeader>
        <div className={PAGE_BODY}>{ready ? body() : null}</div>
      </main>

      {setup && (
        <StatementSettingsModal
          open={settingsOpen}
          settings={setup.settings}
          schoolName={setup.schoolName}
          periodLabel={label || setup.year.label}
          onClose={() => setSettingsOpen(false)}
          onSaved={onSettingsSaved}
        />
      )}

      <Modal isOpen={confirmOpen} onClose={() => !sending && setConfirmOpen(false)} size="md">
        <ModalHeader title={`Send ${summary.count === 1 ? 'statement' : 'statements'}`} subtitle={review?.asOf ? `Balances as of ${formatDateTime(review.asOf)}` : undefined} icon={PaperAirplaneIcon} tone="success" />
        <ModalBody>
          <ConfirmBody
            tone="brand"
            consequences={{
              title: 'Each family gets one email with its PDF attached',
              items: [
                `Subject: ${words?.subject.replace(/\{period\}/gi, label).replace(/\{school\}/gi, setup?.schoolName ?? '') ?? ''}`,
                `Replies go to ${setup?.settings.contactEmail || 'the school'}`,
                ...(alreadySent ? [`${alreadySent} ${alreadySent === 1 ? 'family was' : 'families were'} already sent a statement for this period`] : []),
              ],
            }}
          >
            {/* The full question lives here: the header truncates to one line. */}
            <span className="mb-1 block text-base font-medium text-slate-900">{confirmTitle(summary, label)}</span>
            {confirmLine(summary)}
          </ConfirmBody>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={sending}>Cancel</Button>
          <Button onClick={() => void send()} loading={sending}>
            <PaperAirplaneIcon className="h-4 w-4" /> Send {summary.count}
          </Button>
        </ModalFooter>
      </Modal>
    </>
  )
}

export default function TuitionStatementsPage() {
  return (
    <Suspense fallback={<main className={PAGE} />}>
      <StatementsContent />
    </Suspense>
  )
}

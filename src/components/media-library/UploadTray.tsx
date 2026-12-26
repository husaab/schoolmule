// src/components/media-library/UploadTray.tsx
// The panel at the bottom right: files on their way into the Media Library,
// each with its picture, how far it is and Try again; big downloads and slow
// moves too; and the one question about duplicates. Lives in the shell, so
// everything goes on while the person visits other pages.
'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowPathIcon, ChevronDownIcon, ChevronUpIcon, DocumentIcon, FilmIcon, FolderOpenIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { CheckCircleIcon, ExclamationCircleIcon } from '@heroicons/react/24/solid'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { useScreen } from '@/hooks/useScreen'
import { cornerPlace } from '@/lib/media/corner'
import { formatSize, isVideoFile, TOP } from '@/lib/media/library'
import { isActive, summarize, type UploadRow } from '@/lib/media/uploadQueue'
import { addSample, secondsLeft, timeLeft, uploadTitle, type Sample } from '@/lib/media/words'
import { useCornerStore } from '@/store/useCornerStore'
import { useMediaJobsStore, type MediaJob } from '@/store/useMediaJobsStore'
import { mediaOwner, useMediaLibraryStore } from '@/store/useMediaLibraryStore'
import { useMediaUploadsStore } from '@/store/useMediaUploadsStore'
import { useUserStore } from '@/store/useUserStore'

const STATE: Record<UploadRow['status'], string> = {
  checking: 'Checking', duplicate: 'Already there', waiting: 'Waiting', preparing: 'Preparing', uploading: 'Uploading', done: 'Added', failed: 'Not added',
}
const ICON_BUTTON = 'inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'
/** Failures first, then what is moving; finished ones after those, the waiting last. */
const ORDER: UploadRow['status'][] = ['failed', 'uploading', 'preparing', 'checking', 'duplicate', 'done', 'waiting']
const ROW = 60
const LIST = 300
const HEAD = 64

function Bar({ value, label }: { value: number | null; label: string }) {
  const percent = value === null ? undefined : Math.round(value * 100)
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1 w-full overflow-hidden bg-slate-100">
      <div className={`h-full bg-cyan-600 transition-[width] duration-300 ${percent === undefined ? 'w-1/3 animate-pulse' : ''}`} style={percent === undefined ? undefined : { width: `${percent}%` }} />
    </div>
  )
}

/** How far one file is, around where its tick will be. */
function Ring({ value, label }: { value: number; label: string }) {
  const round = 2 * Math.PI * 9
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 -rotate-90" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <circle cx="12" cy="12" r="9" fill="none" strokeWidth="3" className="stroke-slate-200" />
      <circle cx="12" cy="12" r="9" fill="none" strokeWidth="3" strokeLinecap="round" className="stroke-cyan-600 transition-[stroke-dashoffset] duration-300" strokeDasharray={round} strokeDashoffset={round * (1 - value)} />
    </svg>
  )
}

function Row({ row, onShow }: { row: UploadRow; onShow: (row: UploadRow) => void }) {
  const { retry, remove } = useMediaUploadsStore.getState()
  const line = row.error ?? (row.noPreview ? 'Added without a preview' : row.status === 'done' && isVideoFile(row) ? 'Added. Getting it ready to play' : `${STATE[row.status]} · ${formatSize(row.size)}`)
  return (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-400">
        {/* eslint-disable-next-line @next/next/no-img-element -- made on this computer, or a signed storage link */}
        {row.thumb ? <img src={row.thumb} alt="" className="h-full w-full object-cover" /> : isVideoFile(row) ? <FilmIcon className="h-5 w-5" aria-hidden="true" /> : <DocumentIcon className="h-5 w-5" aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-slate-800" title={row.name}>{row.name}</p>
        <p title={line} className={`text-xs ${row.status === 'failed' ? 'line-clamp-2 text-rose-700' : 'truncate text-slate-500'}`}>{line}</p>
      </div>
      {row.status === 'failed' && row.canRetry && <button type="button" onClick={() => retry(row.key)} aria-label={`Try ${row.name} again`} title="Try again" className={ICON_BUTTON}><ArrowPathIcon className="h-5 w-5" /></button>}
      {row.status === 'done' && <button type="button" onClick={() => onShow(row)} aria-label={`Show ${row.name} in its folder`} title="Show in folder" className={ICON_BUTTON}><FolderOpenIcon className="h-5 w-5" /></button>}
      {row.status !== 'done' && <button type="button" onClick={() => remove(row.key)} aria-label={`${isActive(row) ? 'Cancel' : 'Remove'} ${row.name}`} title={isActive(row) ? 'Cancel' : 'Remove'} className={ICON_BUTTON}><XMarkIcon className="h-4 w-4" /></button>}
      <span className="flex h-6 w-6 shrink-0 items-center justify-center">
        {row.status === 'done' ? <CheckCircleIcon className="h-6 w-6 text-emerald-600" aria-hidden="true" />
          : row.status === 'failed' ? <ExclamationCircleIcon className="h-6 w-6 text-rose-600" aria-hidden="true" />
          : <Ring value={row.status === 'uploading' ? row.progress : 0} label={`${row.name} upload`} />}
      </span>
    </>
  )
}

/** Every file, drawn as it is scrolled to. */
function Rows({ rows, onShow }: { rows: UploadRow[]; onShow: (row: UploadRow) => void }) {
  const [top, setTop] = useState(0)
  const first = Math.max(0, Math.floor(top / ROW) - 3)
  return (
    <div onScroll={(e) => setTop(e.currentTarget.scrollTop)} style={{ height: Math.min(LIST, rows.length * ROW) }} className="overflow-y-auto overscroll-contain border-t border-slate-100" tabIndex={0} aria-label="Each file">
      <ul className="relative" style={{ height: rows.length * ROW }}>
        {rows.slice(first, first + Math.ceil(LIST / ROW) + 6).map((row, i) => (
          <li key={row.key} style={{ top: (first + i) * ROW, height: ROW }} className="absolute inset-x-0 flex items-center gap-2 pl-3 pr-3"><Row row={row} onShow={onShow} /></li>
        ))}
      </ul>
    </div>
  )
}

function Job({ job }: { job: MediaJob }) {
  const { remove } = useMediaJobsStore.getState()
  return (
    <li className="border-t border-slate-100 first:border-t-0">
      <div className="flex items-center gap-2 py-2 pl-4 pr-2">
        <div className="min-w-0 flex-1" role="status">
          <p className="truncate text-sm font-semibold text-slate-900">{job.title}</p>
          <p className={`text-xs ${job.status === 'failed' ? 'text-rose-700' : 'text-slate-500'}`}>{job.detail}</p>
        </div>
        {(job.cancel || job.status !== 'running') && <button type="button" onClick={() => remove(job.id)} aria-label={job.status === 'running' ? `Cancel: ${job.title}` : 'Close'} title={job.status === 'running' ? 'Cancel' : 'Close'} className={ICON_BUTTON}><XMarkIcon className="h-5 w-5" /></button>}
      </div>
      {job.status === 'running' && <Bar value={job.progress} label={job.title} />}
    </li>
  )
}

/** Time left, from how the last 20 seconds went. */
function useTimeLeft(busy: boolean, sent: number, bytes: number): string {
  const [left, setLeft] = useState('')
  const now = useRef({ sent, bytes })
  useEffect(() => { now.current = { sent, bytes } })
  useEffect(() => {
    if (!busy) return
    let samples: Sample[] = []
    const timer = setInterval(() => {
      samples = addSample(samples, { at: Date.now(), sent: now.current.sent })
      setLeft(timeLeft(secondsLeft(samples, now.current.bytes - now.current.sent)))
    }, 1000)
    return () => { clearInterval(timer); setLeft('') }
  }, [busy])
  return left
}

export default function UploadTray() {
  const router = useRouter()
  const rows = useMediaUploadsStore((s) => s.rows)
  const offline = useMediaUploadsStore((s) => s.offline)
  const jobs = useMediaJobsStore((s) => s.jobs)
  const { answerDuplicates, retryFailed, stopAll } = useMediaUploadsStore.getState()
  const owner = useUserStore((s) => mediaOwner(s.user))
  const [open, setOpen] = useState(true)
  const screen = useScreen()
  const { muley, bar } = useCornerStore()
  const box = useRef<HTMLElement>(null)
  const summary = summarize(rows)
  const busy = summary.active > 0
  const left = useTimeLeft(busy && !offline, summary.sent, summary.bytes)
  const downloading = jobs.some((j) => j.status === 'running' && j.cancel)
  const phone = screen.width < 640
  const some = rows.length > 0
  const shown = some || jobs.length > 0

  const at = cornerPlace({ screen, pageLeft: screen.pageLeft, side: 'right', width: 380, height: jobs.length * HEAD + (open && some ? HEAD + LIST + 56 : some ? HEAD : 0), above: phone ? bar : 0, muley })
  // How far up it reaches, for what stands over it on a phone.
  const lift = at.bottom - (phone ? bar : 0) - 12
  useLayoutEffect(() => {
    const { setTray } = useCornerStore.getState()
    const el = box.current
    if (!shown || !el) return setTray(0)
    const watch = new ResizeObserver(() => setTray(el.offsetHeight + lift))
    watch.observe(el)
    return () => { watch.disconnect(); setTray(0) }
  }, [shown, lift])

  // Another account must never carry on with these files.
  useEffect(() => () => { stopAll(); useMediaJobsStore.getState().stopAll() }, [owner, stopAll])

  // On a phone it starts as a slim bar.
  useEffect(() => { if (some) setOpen(!window.matchMedia('(max-width: 639px)').matches) }, [some])

  // How full the library is moves once a batch is through.
  useEffect(() => {
    if (!busy && summary.done > 0) void useMediaLibraryStore.getState().load(true)
  }, [busy, summary.done])

  // Closing the tab stops them: the browser asks first.
  useEffect(() => {
    if (!busy && !downloading) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy, downloading])

  if (!shown) return null
  const files = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`
  const listed = open ? [...rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)) : []
  const retryable = rows.filter((r) => r.status === 'failed' && r.canRetry).length
  const showInFolder = (row: UploadRow) => {
    if (phone) setOpen(false)
    router.push(`/media-library?${new URLSearchParams({ folder: row.folderId ?? TOP, show: row.itemId ?? '' })}`)
  }
  let status: ReactNode = summary.failed > 0 && !busy ? 'Files that failed are at the top of the list' : 'In your Media Library'
  if (offline) status = 'No connection. It goes on by itself when you’re back online.'
  else if (busy) status = left || 'Keep this tab open until it’s done'

  return (
    <>
      <section ref={box} aria-label="Media Library uploads" data-still style={{ left: at.left, bottom: at.bottom, width: at.width }} className="fixed z-[52] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl print:hidden">
        {jobs.length > 0 && <ul>{jobs.map((job) => <Job key={job.id} job={job} />)}</ul>}
        {some && (
          <div className={jobs.length > 0 ? 'border-t border-slate-200' : ''}>
            <div className="flex items-center gap-1 py-2 pl-4 pr-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900" role="status">{uploadTitle(summary)}</p>
                <p className="truncate text-xs text-slate-500">{status}</p>
              </div>
              <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? 'Make the upload panel small' : 'Show each file'} title={open ? 'Make small' : 'Show each file'} className={ICON_BUTTON}>
                {open ? <ChevronDownIcon className="h-5 w-5" /> : <ChevronUpIcon className="h-5 w-5" />}
              </button>
              {!busy && summary.asking === 0 && <button type="button" onClick={() => stopAll()} aria-label="Close the upload panel" title="Close" className={ICON_BUTTON}><XMarkIcon className="h-5 w-5" /></button>}
            </div>
            {busy && <Bar value={summary.progress} label="All uploads" />}
            {open && <Rows rows={listed} onShow={showInFolder} />}
            {open && (busy || retryable > 0) && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-3 py-2">
                {retryable > 0 && <Button type="button" variant="secondary" onClick={retryFailed}>{retryable === 1 ? 'Try the failed one again' : `Try all ${retryable} failed again`}</Button>}
                {busy && <Button type="button" variant="secondary" onClick={cancelAll}>Cancel all</Button>}
              </div>
            )}
          </div>
        )}
      </section>

      <Modal isOpen={summary.asking > 0 && !rows.some((r) => r.status === 'checking')} onClose={() => answerDuplicates('skip')} hideClose ariaLabel="Files already there" style="w-full max-w-md">
        <ModalHeader title={summary.asking === 1 ? 'This file is already there' : `${files(summary.asking)} are already there`} tone="warning" />
        <ModalBody>
          <p className="text-sm text-slate-600">
            {summary.asking === 1 ? 'A file with the same name, size and date is' : 'Files with the same name, size and date are'} already in the folder. This answer goes for {summary.asking === 1 ? 'it' : 'all of them'}.
          </p>
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
            {rows.filter((r) => r.status === 'duplicate').slice(0, 50).map((r) => <li key={r.key} className="truncate">{r.name}</li>)}
          </ul>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={() => answerDuplicates('keep')}>Keep both</Button>
          <Button type="button" onClick={() => answerDuplicates('skip')}>Skip {summary.asking === 1 ? 'it' : 'them'}</Button>
        </ModalFooter>
      </Modal>
    </>
  )
}

/** Cancel everything still on its way, giving each place back. */
function cancelAll() {
  const { rows, remove } = useMediaUploadsStore.getState()
  rows.filter((r) => r.status !== 'done' && r.status !== 'failed').forEach((r) => remove(r.key))
}

// src/components/media-library/UploadTray.tsx
// The files on their way into the Media Library: how far along, each one's
// state with Cancel and Try again, and the one question about duplicates.
// Lives in the shell, so uploads go on while the person visits other pages.
'use client'

import { useEffect, useState } from 'react'
import { ArrowPathIcon, CheckCircleIcon, ChevronDownIcon, ChevronUpIcon, ExclamationCircleIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { formatSize } from '@/lib/media/library'
import { isActive, summarize, type UploadRow } from '@/lib/media/uploadQueue'
import { mediaOwner, useMediaLibraryStore } from '@/store/useMediaLibraryStore'
import { useMediaUploadsStore } from '@/store/useMediaUploadsStore'
import { useUserStore } from '@/store/useUserStore'

const STATE: Record<UploadRow['status'], string> = {
  checking: 'Checking', duplicate: 'Already there', waiting: 'Waiting', preparing: 'Preparing', uploading: 'Uploading', done: 'Added', failed: 'Not added',
}
const ICON_BUTTON = 'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'
/** Failures first, then what is moving; finished ones last. */
const ORDER: UploadRow['status'][] = ['failed', 'uploading', 'preparing', 'checking', 'duplicate', 'waiting', 'done']
const SHOWN = 200

function Bar({ value, label }: { value: number; label: string }) {
  const percent = Math.round(value * 100)
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full bg-cyan-600 transition-[width] duration-300" style={{ width: `${percent}%` }} />
    </div>
  )
}

function Row({ row }: { row: UploadRow }) {
  const { retry, remove } = useMediaUploadsStore.getState()
  const line = row.error ?? (row.noPreview ? 'Added without a preview' : `${STATE[row.status]} · ${formatSize(row.size)}`)
  return (
    <li className="flex items-center gap-2 py-1.5 pl-4 pr-2">
      {row.status === 'done' && <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />}
      {row.status === 'failed' && <ExclamationCircleIcon className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-slate-800">{row.name}</p>
        <p className={`text-xs ${row.status === 'failed' ? 'text-rose-700' : 'text-slate-500'}`}>{line}</p>
        {row.status === 'uploading' && <div className="mt-1"><Bar value={row.progress} label={`${row.name} upload`} /></div>}
      </div>
      {row.status === 'failed' && row.canRetry && (
        <button type="button" onClick={() => retry(row.key)} aria-label={`Try ${row.name} again`} title="Try again" className={ICON_BUTTON}><ArrowPathIcon className="h-4 w-4" /></button>
      )}
      {row.status !== 'done' && (
        <button type="button" onClick={() => remove(row.key)} aria-label={`${isActive(row) ? 'Cancel' : 'Remove'} ${row.name}`} title={isActive(row) ? 'Cancel' : 'Remove'} className={ICON_BUTTON}><XMarkIcon className="h-4 w-4" /></button>
      )}
    </li>
  )
}

export default function UploadTray() {
  const rows = useMediaUploadsStore((s) => s.rows)
  const offline = useMediaUploadsStore((s) => s.offline)
  const { answerDuplicates, clearDone, retryFailed, stopAll } = useMediaUploadsStore.getState()
  const owner = useUserStore((s) => mediaOwner(s.user))
  const [open, setOpen] = useState(false)
  const summary = summarize(rows)
  const busy = summary.active > 0

  // Another account must never carry on with these files.
  useEffect(() => () => stopAll(), [owner, stopAll])

  // How full the library is moves once a batch is through.
  useEffect(() => {
    if (!busy && summary.done > 0) void useMediaLibraryStore.getState().load(true)
  }, [busy, summary.done])

  // Closing the tab stops them: the browser asks first.
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  if (rows.length === 0) return null
  const files = (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`
  const title = busy
    ? `Adding ${summary.done + 1} of ${summary.done + summary.active}`
    : summary.asking > 0 ? `${files(summary.asking)} already there`
    : summary.failed > 0 ? `${files(summary.failed)} not added` : `${files(summary.done)} added`
  const listed = open ? [...rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)) : []
  const retryable = rows.filter((r) => r.status === 'failed' && r.canRetry).length

  return (
    <>
      {/* On a phone it sits above Muley's button, which would cover its own. */}
      <section aria-label="Media Library uploads" className="fixed inset-x-3 bottom-24 z-30 sm:bottom-3 mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center gap-2 py-2.5 pl-4 pr-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900" role="status">{title}</p>
            <p className="text-xs text-slate-500">
              {offline ? 'No connection. It goes on by itself when you’re back online.' : busy ? 'Keep this tab open until it’s done.' : summary.failed > 0 && summary.done > 0 ? `${files(summary.done)} added` : 'In your Media Library'}
            </p>
          </div>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? 'Hide the list' : 'Show each file'} className={ICON_BUTTON}>
            {open ? <ChevronDownIcon className="h-5 w-5" /> : <ChevronUpIcon className="h-5 w-5" />}
          </button>
          {!busy && summary.asking === 0 && (
            <button type="button" onClick={() => stopAll()} aria-label="Close the upload list" className={ICON_BUTTON}><XMarkIcon className="h-5 w-5" /></button>
          )}
        </div>
        {busy && <div className="px-4 pb-3"><Bar value={summary.progress} label="All uploads" /></div>}
        {open && (
          <>
            <ul className="max-h-[45vh] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
              {listed.slice(0, SHOWN).map((row) => <Row key={row.key} row={row} />)}
              {listed.length > SHOWN && <li className="px-4 py-2 text-xs text-slate-500">and {listed.length - SHOWN} more</li>}
            </ul>
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-3 py-2">
              {retryable > 0 && <Button type="button" variant="secondary" onClick={retryFailed}>Try {files(retryable)} again</Button>}
              {summary.done > 0 && busy && <Button type="button" variant="secondary" onClick={clearDone}>Clear finished</Button>}
              {busy && <Button type="button" variant="secondary" onClick={() => stopAllAndCancel()}>Cancel all</Button>}
            </div>
          </>
        )}
      </section>

      <Modal isOpen={summary.asking > 0 && !rows.some((r) => r.status === 'checking')} onClose={() => answerDuplicates('skip')} hideClose ariaLabel="Files already there" style="w-full max-w-md">
        <ModalHeader title={summary.asking === 1 ? 'This file is already there' : `${summary.asking} files are already there`} tone="warning" />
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
function stopAllAndCancel() {
  const { rows, remove } = useMediaUploadsStore.getState()
  rows.filter((r) => r.status !== 'done').forEach((r) => remove(r.key))
}

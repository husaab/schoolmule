// The Media Library's dialogs: name a folder, a file's details, move, delete,
// and a download on its way.
'use client'

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDownTrayIcon, FolderArrowDownIcon, FolderIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, Field, FieldRow, inputClass, ModalBody, ModalFooter, ModalHeader, RecordFacts, textareaClass } from '@/components/shared/modalKit'
import { CAPTION_MAX, formatSize, moveTargets, stemOf } from '@/lib/media/library'
import { downloadZip } from '@/lib/media/download'
import type { MediaFolder, MediaItem } from '@/services/types/mediaLibrary'

const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : 'That didn’t work. Try again.')

/** Runs a dialog's one action: busy while it does, its error in the dialog, closed when it worked. */
function useAction(onClose: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
      onClose()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }
  return { busy, error, run }
}

const Problem = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="text-sm text-rose-700">{children}</p> : null)

/** New folder, or a new name for one. */
export function FolderNameDialog({ folder, where, onSave, onClose }: { folder: MediaFolder | null; where: string; onSave: (name: string) => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState(folder?.name ?? '')
  const { busy, error, run } = useAction(onClose)
  const id = useId()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) void run(() => onSave(name.trim()))
  }
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel={folder ? 'Rename folder' : 'New folder'} style="w-full max-w-md">
      <form onSubmit={submit}>
        <ModalHeader title={folder ? 'Rename folder' : 'New folder'} subtitle={folder ? undefined : `In ${where}`} icon={FolderIcon} />
        <ModalBody>
          <Field label="Name" htmlFor={id}>
            <input id={id} autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </Field>
          <Problem>{error}</Problem>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>{folder ? 'Rename' : 'Create folder'}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

/** Name, caption and date of one file; read only for a file someone else added. */
export function DetailsDialog({ item, where, editable, onSave, onMakePreview, onClose }: {
  item: MediaItem
  where: string
  editable: boolean
  onSave: (patch: { name?: string; caption?: string; takenAt?: string | null }) => Promise<unknown>
  onMakePreview: (() => Promise<unknown>) | null
  onClose: () => void
}) {
  const ext = item.name.slice(stemOf(item.name).length)
  const [name, setName] = useState(stemOf(item.name))
  const [caption, setCaption] = useState(item.caption ?? '')
  const [date, setDate] = useState(item.takenAt?.slice(0, 10) ?? '')
  const [clock, setClock] = useState(item.takenAt && !item.takenAt.endsWith('T00:00:00') ? item.takenAt.slice(11, 16) : '')
  const { busy, error, run } = useAction(onClose)
  const id = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const patch: Parameters<typeof onSave>[0] = {}
    if (name.trim() !== stemOf(item.name)) patch.name = name.trim()
    if (caption.trim() !== (item.caption ?? '')) patch.caption = caption.trim()
    const before = item.takenAt?.slice(0, 16) ?? ''
    const after = date ? `${date}T${clock || '00:00'}` : ''
    // An untouched date keeps the photo's own seconds and time zone.
    if (after !== before) patch.takenAt = after ? `${after}:00` : null
    void run(async () => { if (Object.keys(patch).length) await onSave(patch) })
  }

  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel="File details" style="w-full max-w-lg">
      <form onSubmit={submit}>
        <ModalHeader title="Details" subtitle={item.name} icon={PencilSquareIcon} />
        <ModalBody>
          {editable ? (
            <>
              <Field label="Name" htmlFor={`${id}n`}>
                <div className="flex items-center gap-2">
                  <input id={`${id}n`} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className={inputClass} />
                  {ext && <span className="shrink-0 text-sm text-slate-500">{ext}</span>}
                </div>
              </Field>
              <Field label="Caption" htmlFor={`${id}c`} hint={`${caption.length} of ${CAPTION_MAX}`}>
                <textarea id={`${id}c`} rows={3} value={caption} maxLength={CAPTION_MAX} onChange={(e) => setCaption(e.target.value)} className={textareaClass} />
              </Field>
              <FieldRow>
                <Field label="Date taken" htmlFor={`${id}d`} hint={item.takenAt ? undefined : 'This file has no date of its own, so it sorts by the day it was added.'}>
                  <input id={`${id}d`} type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
                </Field>
                <Field label="Time" htmlFor={`${id}t`} hint="Optional">
                  <input id={`${id}t`} type="time" value={clock} disabled={!date} onChange={(e) => setClock(e.target.value)} className={inputClass} />
                </Field>
              </FieldRow>
            </>
          ) : (
            <>
              {item.caption && <p className="whitespace-pre-line text-sm text-slate-700">{item.caption}</p>}
              <p className="text-sm text-slate-500">{item.addedBy.name} added this file, so only they or someone who manages the library can change it.</p>
            </>
          )}
          <RecordFacts facts={[
            { label: 'Added by', value: item.addedBy.name },
            { label: 'Added', value: new Date(item.addedAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) },
            { label: 'Size', value: item.width && item.height ? `${formatSize(item.sizeBytes)}, ${item.width} × ${item.height}` : formatSize(item.sizeBytes) },
            { label: 'Folder', value: where },
          ]} />
          {onMakePreview && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
              <p className="min-w-0 flex-1 text-sm text-slate-600">This photo has no preview. The original is safe.</p>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => void run(onMakePreview)}>Make preview</Button>
            </div>
          )}
          <Problem>{error}</Problem>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>{editable ? 'Cancel' : 'Close'}</Button>
          {editable && <Button type="submit" loading={busy} disabled={!name.trim()}>Save</Button>}
        </ModalFooter>
      </form>
    </Modal>
  )
}

/** Where to: the top level or any folder. */
export function MoveDialog({ title, folders, moving, from, onMove, onClose }: {
  title: string
  folders: MediaFolder[]
  /** The folder being moved: it and what is inside it aren't offered. */
  moving: string | null
  from: string | null
  onMove: (folderId: string | null) => Promise<unknown>
  onClose: () => void
}) {
  const [to, setTo] = useState<string | null | undefined>(undefined)
  const { busy, error, run } = useAction(onClose)
  const option = (id: string | null, name: string, depth: number) => {
    const here = id === from
    return (
      <li key={id ?? 'top'}>
        <label className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm ${here ? 'text-slate-400' : 'cursor-pointer text-slate-700 hover:bg-slate-50'} ${to === id ? 'bg-cyan-50 font-medium text-cyan-800' : ''}`} style={{ paddingLeft: 12 + Math.min(depth, 8) * 18 }}>
          <input type="radio" name="move-to" className="accent-cyan-600" checked={to === id} disabled={here} onChange={() => setTo(id)} />
          <FolderIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{name}</span>
          {here && <span className="shrink-0 text-xs">(here now)</span>}
        </label>
      </li>
    )
  }
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel={title} style="w-full max-w-md">
      <ModalHeader title={title} icon={FolderArrowDownIcon} />
      <ModalBody>
        <ul className="max-h-[45vh] overflow-y-auto rounded-xl border border-slate-200 p-1">
          {option(null, 'Media Library (top level)', 0)}
          {moveTargets(folders, moving).map(({ folder, depth }) => option(folder.folderId, folder.name, depth + 1))}
        </ul>
        <Problem>{error}</Problem>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" loading={busy} disabled={to === undefined} onClick={() => void run(() => onMove(to ?? null))}>Move here</Button>
      </ModalFooter>
    </Modal>
  )
}

/** Yes or no, for deleting, erasing and emptying the trash. */
export function ConfirmDialog({ title, action, children, onConfirm, onClose }: { title: string; action: string; children: ReactNode; onConfirm: () => Promise<unknown>; onClose: () => void }) {
  const { busy, error, run } = useAction(onClose)
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel={title} style="w-full max-w-md">
      <ModalHeader title={title} icon={TrashIcon} tone="danger" />
      <ModalBody>
        <ConfirmBody>{children}</ConfirmBody>
        <Problem>{error}</Problem>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" variant="danger" loading={busy} onClick={() => void run(onConfirm)}>{action}</Button>
      </ModalFooter>
    </Modal>
  )
}

/** Several originals on their way into a zip on this computer. */
export function DownloadDialog({ items, onClose }: { items: MediaItem[]; onClose: () => void }) {
  const [done, setDone] = useState(0)
  const [result, setResult] = useState<{ error?: string; missing: string[] } | null>(null)

  useEffect(() => {
    const stop = new AbortController()
    // A tick later, so React's development double mount doesn't start it twice.
    const start = setTimeout(() => {
      downloadZip(items, setDone, stop.signal).then(
        ({ missing }) => { if (missing.length) setResult({ missing }); else onClose() },
        (err) => { if (!stop.signal.aborted) setResult({ error: messageOf(err), missing: [] }) },
      )
    })
    return () => { clearTimeout(start); stop.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one download per opening
  }, [])

  const percent = Math.round((done / items.length) * 100)
  return (
    <Modal isOpen onClose={onClose} hideClose ariaLabel="Download" style="w-full max-w-md">
      <ModalHeader title={result ? 'Download finished' : `Downloading ${items.length} files`} subtitle="The originals, in a zip file" icon={ArrowDownTrayIcon} />
      <ModalBody>
        {result ? (
          <>
            {result.error && <Problem>{result.error}</Problem>}
            {result.missing.length > 0 && (
              <div className="text-sm text-slate-700">
                <p>{result.missing.length === 1 ? 'One file' : `${result.missing.length} files`} couldn’t be downloaded. The rest are saved.</p>
                <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-5">{result.missing.map((name, i) => <li key={`${name}${i}`}>{name}</li>)}</ul>
              </div>
            )}
          </>
        ) : (
          <div>
            <p className="mb-2 text-sm text-slate-600" role="status">{done < items.length ? `${done} of ${items.length} ready` : 'Putting the zip together'}</p>
            <div role="progressbar" aria-label="Download" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-cyan-600 transition-[width]" style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>{result ? 'Close' : 'Cancel'}</Button>
      </ModalFooter>
    </Modal>
  )
}

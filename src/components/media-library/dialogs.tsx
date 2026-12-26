// The Media Library's dialogs: name a folder, a file's details, where to move
// to, and erasing for good.
'use client'

import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowUpTrayIcon, EyeIcon, FolderArrowDownIcon, FolderIcon, FolderPlusIcon, MagnifyingGlassIcon, PencilSquareIcon, TrashIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, Field, FieldRow, inputClass, ModalBody, ModalFooter, ModalHeader, RecordFacts, textareaClass } from '@/components/shared/modalKit'
import { CAPTION_MAX, folderPathLabel, formatSize, moveTargets, stemOf, type UploadCheck } from '@/lib/media/library'
import { audienceLines, countOf, uploadQuestion, videoLength } from '@/lib/media/words'
import type { MediaAudienceChange, MediaFolder, MediaItem } from '@/services/types/mediaLibrary'
import { sharingFacts } from './DetailsPanel'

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

/** A name for a new folder. */
export function FolderNameDialog({ where, detail, onSave, onClose }: { where: string; detail?: string; onSave: (name: string) => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState('')
  const { busy, error, run } = useAction(onClose)
  const id = useId()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) void run(() => onSave(name.trim()))
  }
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel="New folder" style="w-full max-w-md">
      <form onSubmit={submit}>
        <ModalHeader title="New folder" subtitle={detail ?? `In ${where}`} icon={FolderIcon} />
        <ModalBody>
          <Field label="Name" htmlFor={id}>
            <input id={id} autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </Field>
          <Problem>{error}</Problem>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>Create folder</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

/** Name, caption and date of one file; read only for someone who may only view it. */
export function DetailsDialog({ item, where, editable, onSave, onMakePreview, onRetryVideo, onShare, onClose }: {
  item: MediaItem
  where: string
  editable: boolean
  /** Shows at once and saves behind it. */
  onSave: (patch: { name?: string; caption?: string; takenAt?: string | null }) => void
  onMakePreview: (() => Promise<unknown>) | null
  onRetryVideo: (() => Promise<unknown>) | null
  onShare: (() => void) | null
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
    if (Object.keys(patch).length) onSave(patch)
    onClose()
  }

  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel="File details" style="w-full max-w-lg">
      <form onSubmit={submit}>
        <ModalHeader title="Details" subtitle={item.name} icon={PencilSquareIcon} />
        <ModalBody>
          {item.video?.state === 'preparing' && <p className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-600">Getting this video ready to play. You can download the original meanwhile.</p>}
          {item.video?.state === 'failed' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
              <p className="min-w-0 flex-1 text-sm text-slate-600">This video couldn’t be made ready to play. The original is safe, and you can download it.</p>
              {onRetryVideo && <Button type="button" variant="secondary" disabled={busy} onClick={() => void run(onRetryVideo)}>Try again</Button>}
            </div>
          )}
          {editable ? (
            <>
              <Field label="Name" htmlFor={`${id}n`}>
                <div className="flex items-center gap-2">
                  <input id={`${id}n`} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className={inputClass} />
                  {ext && <span className="shrink-0 text-sm text-slate-500">{ext}</span>}
                </div>
              </Field>
              <Field label="Caption" htmlFor={`${id}c`} hint={`${caption.length} of ${CAPTION_MAX}${item.families ? '. Families see captions.' : ''}`}>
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
              <p className="text-sm text-slate-500">You can view and download this file, but not change it.</p>
            </>
          )}
          <RecordFacts facts={[
            { label: 'Added by', value: item.addedBy.name },
            { label: 'Added', value: new Date(item.addedAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) },
            { label: 'Size', value: item.width && item.height ? `${formatSize(item.sizeBytes)}, ${item.width} × ${item.height}` : formatSize(item.sizeBytes) },
            ...(item.video?.durationMs ? [{ label: 'Length', value: videoLength(item.video.durationMs) }] : []),
            { label: 'Folder', value: where },
            ...sharingFacts(item).map(([label, value]) => ({ label, value })),
          ]} />
          {onShare && <Button type="button" variant="secondary" onClick={onShare}><UserPlusIcon className="h-4 w-4" />Share</Button>}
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

/** Where to: the top level or any folder, found by its name, or a new one. Does all that dragging does. */
export function MoveDialog({ title, folders, moving, from, top, onMove, onNewFolder, onClose }: {
  title: string
  /** What the top level is called; null for someone who can't put things there. */
  top: string | null
  folders: MediaFolder[]
  /** Folders being moved: they and what is inside them aren't offered. */
  moving: ReadonlySet<string>
  /** Where everything already is; undefined when it comes from several places. */
  from: string | null | undefined
  onMove: (folderId: string | null) => void
  onNewFolder: (name: string, parentId: string | null) => Promise<MediaFolder>
  onClose: () => void
}) {
  const [to, setTo] = useState<string | null | undefined>(undefined)
  const [search, setSearch] = useState('')
  const [making, setMaking] = useState<string | null>(null)
  const { busy, error, run } = useAction(() => setMaking(null))
  const find = search.trim().toLowerCase()
  const asked = to === undefined ? (from ?? null) : to
  const mayAdd = (id: string | null) => (id === null ? top !== null : Boolean(folders.find((f) => f.folderId === id)?.canAdd))
  const parentName = asked ? folders.find((f) => f.folderId === asked)?.name ?? top : top
  const make = () => {
    const name = making?.trim()
    if (name) void run(async () => { setTo((await onNewFolder(name, asked)).folderId); setSearch('') })
  }
  const option = (id: string | null, name: string, depth: number, path?: string) => {
    const here = id === from
    const off = here || !mayAdd(id)
    return (
      <li key={id ?? 'top'}>
        <label className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm ${off ? 'text-slate-500' : 'cursor-pointer text-slate-700 hover:bg-slate-50'} ${to === id ? 'bg-cyan-50 font-medium text-cyan-800' : ''}`} style={{ paddingLeft: 12 + Math.min(depth, 8) * 18 }}>
          <input type="radio" name="move-to" className="accent-cyan-600" checked={to === id} disabled={off} onChange={() => setTo(id)} />
          <FolderIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0"><span className="block truncate">{name}</span>{path && <span className="block truncate text-xs font-normal text-slate-500">in {path}</span>}</span>
          {off && <span className="shrink-0 text-xs">{here ? '(here now)' : '(view only)'}</span>}
        </label>
      </li>
    )
  }
  const rows = moveTargets(folders, moving)
  const found = find ? rows.filter((r) => r.folder.name.toLowerCase().includes(find)) : rows
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel={title} style="w-full max-w-md">
      <ModalHeader title={title} icon={FolderArrowDownIcon} />
      <ModalBody className="!space-y-3">
        <div className="relative">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search folders" aria-label="Search folders" className={`${inputClass} pl-9`} />
        </div>
        <ul aria-label="Folders" className="h-[38vh] overflow-y-auto rounded-xl border border-slate-200 p-1">
          {!find && top && option(null, `${top} (top level)`, 0)}
          {found.map(({ folder, depth }) => option(folder.folderId, folder.name, find ? 0 : depth + 1, find && folder.parentId ? folderPathLabel(folders, folder.parentId) : undefined))}
          {find && found.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">No folder has that name.</li>}
        </ul>
        {making === null
          ? mayAdd(asked) && <Button type="button" variant="secondary" onClick={() => setMaking('')}><FolderPlusIcon className="h-4 w-4" />New folder in {parentName}</Button>
          : (
            <div className="flex items-center gap-2">
              <input autoFocus value={making} maxLength={120} onChange={(e) => setMaking(e.target.value)} aria-label="Name of the new folder" placeholder="Name of the new folder" className={inputClass}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); make() } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setMaking(null) } }} />
              <Button type="button" loading={busy} disabled={!making.trim()} onClick={make}>Create</Button>
            </div>
          )}
        <Problem>{error}</Problem>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" disabled={to === undefined} onClick={() => { onClose(); onMove(to ?? null) }}>Move here</Button>
      </ModalFooter>
    </Modal>
  )
}

/** Said before a move or a delete that changes who can see something. `to` null is the trash. */
export function AudienceDialog({ change, photos, to, onConfirm, onClose }: { change: MediaAudienceChange; photos: boolean; to: string | null; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel="This changes who can see them" style="w-full max-w-md">
      <ModalHeader title={to === null ? `Delete ${countOf(change, photos)}?` : `Move to ${to}?`} icon={EyeIcon} />
      <ModalBody><ConfirmBody>{audienceLines(change, photos).map((l) => <span key={l} className="block">{l}</span>)}</ConfirmBody></ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="button" autoFocus variant={to === null ? 'danger' : 'primary'} onClick={() => { onClose(); onConfirm() }}>{to === null ? 'Delete' : 'Move'}</Button>
      </ModalFooter>
    </Modal>
  )
}

/** Yes or no, before erasing for good. */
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

/** What a large upload comes to, before any of it is sent; or that it doesn't fit. */
export function BigUploadDialog({ check, onStart, onClose }: { check: UploadCheck; onStart: () => void; onClose: () => void }) {
  const { title, text } = uploadQuestion(check)
  return (
    <Modal isOpen onClose={onClose} closeOnEscape ariaLabel={title} style="w-full max-w-md">
      <ModalHeader title={title} icon={ArrowUpTrayIcon} tone={check.fits ? undefined : 'warning'} />
      <ModalBody>
        <p className="text-sm text-slate-600">{text}</p>
        {check.fits && <p className="text-sm text-slate-600">This can take a while. Keep the tab open until it’s done; if the connection drops, it goes on from where it was.</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>{check.fits ? 'Cancel' : 'Close'}</Button>
        {check.fits && <Button type="button" onClick={() => { onClose(); onStart() }}>Upload</Button>}
      </ModalFooter>
    </Modal>
  )
}

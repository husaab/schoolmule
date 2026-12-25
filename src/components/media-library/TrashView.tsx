// The library's trash: deleted files and folders, for 30 days.
'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowUturnLeftIcon, FolderIcon, TrashIcon } from '@heroicons/react/24/outline'
import { DocumentIcon } from '@heroicons/react/24/solid'
import EmptyState from '@/components/ui/EmptyState'
import Spinner from '@/components/Spinner'
import { Button } from '@/components/shared/modalKit'
import { canChange, formatSize } from '@/lib/media/library'
import { actOnMedia, emptyMediaTrash, getMediaTrash } from '@/services/mediaLibraryService'
import type { MediaLibraryStatus, MediaTrash } from '@/services/types/mediaLibrary'
import { useNotificationStore } from '@/store/useNotificationStore'
import { ConfirmDialog } from './dialogs'

type Target = { itemIds?: string[]; folderIds?: string[]; name: string }

export default function TrashView({ status, onChanged }: { status: MediaLibraryStatus; onChanged: () => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [trash, setTrash] = useState<MediaTrash | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [erasing, setErasing] = useState<Target | 'all' | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setTrash(await getMediaTrash())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The trash couldn’t be loaded.')
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const more = async () => {
    if (!trash?.next) return
    setBusy(true)
    try {
      const page = await getMediaTrash(trash.next)
      setTrash((t) => t && { ...page, folders: t.folders, items: [...t.items, ...page.items] })
    } catch (err) {
      notify(err instanceof Error ? err.message : 'The rest couldn’t be loaded', 'error')
    } finally {
      setBusy(false)
    }
  }
  const restore = async ({ name, ...what }: Target) => {
    setBusy(true)
    try {
      await actOnMedia('restore', what)
      notify(`${name} restored`, 'success')
      await load()
      onChanged()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'It couldn’t be restored', 'error')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <EmptyState icon={TrashIcon} title={error} action={<Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button>} />
  if (!trash) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>
  const empty = trash.items.length === 0 && trash.folders.length === 0
  const when = (iso: string) => {
    const left = Math.max(0, Math.ceil((new Date(iso).getTime() + status.trashDays * 86_400_000 - Date.now()) / 86_400_000))
    return `Deleted ${new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })} · erased in ${left} ${left === 1 ? 'day' : 'days'}`
  }
  const row = (key: string, icon: React.ReactNode, name: string, detail: string, target: Target, mayErase: boolean) => (
    <li key={key} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-400">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-800">{name}</span>
        <span className="block text-xs text-slate-500">{detail}</span>
      </span>
      <Button type="button" variant="secondary" disabled={busy} onClick={() => void restore(target)} aria-label={`Restore ${name}`}>
        <ArrowUturnLeftIcon className="h-4 w-4" /><span className="hidden sm:inline">Restore</span>
      </Button>
      {mayErase && (
        <button type="button" disabled={busy} onClick={() => setErasing(target)} aria-label={`Erase ${name} for good`} title="Erase for good" className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
          <TrashIcon className="h-5 w-5" />
        </button>
      )}
    </li>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-600">
          Deleted files stay here for {status.trashDays} days, then they are erased for good. Until then they count toward the storage limit.
          {!status.canManage && ' You see the files you added or deleted.'}
        </p>
        {status.canManage && !empty && <Button type="button" variant="danger" onClick={() => setErasing('all')}>Empty trash</Button>}
      </div>
      {empty ? <EmptyState icon={TrashIcon} title="The trash is empty" className="rounded-2xl border border-slate-200 bg-white" /> : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {trash.folders.map((f) => row(f.folderId, <FolderIcon className="h-6 w-6" />, f.name, `Folder with ${f.files} ${f.files === 1 ? 'file' : 'files'} · ${when(f.deletedAt)}`, { folderIds: [f.folderId], name: f.name }, true))}
          {trash.items.map((i) => row(
            i.itemId,
            // eslint-disable-next-line @next/next/no-img-element -- a signed storage link
            i.thumbUrl ? <img src={i.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : <DocumentIcon className="h-6 w-6" />,
            i.name, `${formatSize(i.sizeBytes)} · ${when(i.deletedAt!)}`, { itemIds: [i.itemId], name: i.name }, canChange(i, status),
          ))}
        </ul>
      )}
      {trash.next && <div className="text-center"><Button type="button" variant="secondary" loading={busy} onClick={() => void more()}>Show more</Button></div>}

      {erasing && (
        <ConfirmDialog
          title={erasing === 'all' ? 'Empty the trash?' : `Erase ${erasing.name}?`}
          action={erasing === 'all' ? 'Empty trash' : 'Erase for good'}
          onClose={() => setErasing(null)}
          onConfirm={async () => {
            if (erasing === 'all') await emptyMediaTrash()
            else await actOnMedia('erase', { itemIds: erasing.itemIds, folderIds: erasing.folderIds })
            await load()
            onChanged()
          }}
        >
          {erasing === 'all' ? 'Everything in the trash, whoever added it, is erased for good.' : 'It is erased for good, for everyone.'} This can’t be undone.
        </ConfirmDialog>
      )}
    </div>
  )
}

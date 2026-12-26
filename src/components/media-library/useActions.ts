// What can be done with a selection. Everything shows at once and is saved
// behind it with one request; what couldn't be saved is put back, and why is
// said at the bottom left, where Undo is too.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { audienceOf, canChange, isFolderOpen, stemOf } from '@/lib/media/library'
import { insertItems, removeItems, replaceItem } from '@/lib/media/listState'
import { folderKey, isFolderKey, isSelected, itemKey, targetOf, type Selection } from '@/lib/media/selection'
import { doneLine, leftLine, undoneLine } from '@/lib/media/words'
import { isApiError } from '@/services/apiClient'
import { actOnMedia, hideSharedMedia, undoMediaChange, unhideSharedMedia, updateMediaFolder, updateMediaItem } from '@/services/mediaLibraryService'
import type { MediaAction, MediaAudienceChange, MediaFolder, MediaItem, MediaLibraryStatus, MediaQuery, MediaTarget } from '@/services/types/mediaLibrary'
import { useMediaJobsStore } from '@/store/useMediaJobsStore'
import type { Message } from './UndoMessage'
import type { ItemsState, MediaItems } from './useMediaItems'

const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : 'That didn’t work. Try again.')
const DOING: Record<MediaAction, string> = { move: 'Moving', pin: 'Pinning', unpin: 'Unpinning', trash: 'Moving to Trash', restore: 'Restoring', erase: 'Erasing' }

interface Input {
  query: MediaQuery
  list: MediaItems
  folders: MediaFolder[]
  setFolders: (change: (folders: MediaFolder[]) => MediaFolder[]) => void
  loadFolders: () => Promise<void>
  status: MediaLibraryStatus
  refreshStatus: () => void
}
/** A move that lets people in or shuts them out, waiting for a yes. */
export interface Asking { change: MediaAudienceChange; photos: boolean; to: string; go: () => void }
export interface MoveTo { toFolderId?: string | null; name: string; newFolder?: { name: string; parentId: string | null } }

export function useActions(input: Input) {
  // An action goes on after its render, and the person may be in another folder by then.
  const now = useRef(input)
  useEffect(() => { now.current = input })
  const [message, setMessage] = useState<Message | null>(null)
  const [asking, setAsking] = useState<Asking | null>(null)
  const count = useRef(0)
  /** What Ctrl+Z takes back, the last one last. */
  const stack = useRef<string[]>([])

  const undoRef = useRef<(changeId?: string) => Promise<void>>(async () => {})
  const say = useCallback((text: string, extra: { more?: string | null; bad?: boolean; changeId?: string | null; onUndo?: () => void } = {}) => {
    const { changeId, onUndo, ...rest } = extra
    if (changeId) stack.current.push(changeId)
    setMessage({ id: (count.current += 1), text, ...rest, undo: changeId ? () => void undoRef.current(changeId) : onUndo })
  }, [])
  const fresh = useCallback(() => Promise.all([now.current.list.refresh(), now.current.loadFolders()]), [])

  const undo = useCallback(async (changeId?: string) => {
    const id = changeId ?? stack.current[stack.current.length - 1]
    if (!id) { say('Nothing to undo'); return }
    stack.current = stack.current.filter((x) => x !== id)
    say('Undoing…')
    try {
      const undone = await useMediaJobsStore.getState().watch('Undoing', undoMediaChange(id))
      await fresh()
      say(undoneLine(undone))
    } catch (err) {
      say(messageOf(err), { bad: true })
    }
  }, [say, fresh])
  useEffect(() => { undoRef.current = undo }, [undo])

  /** Saved first and shown after: a move from out of sight, or one that may change who can see something. */
  const carefully = useCallback(async function move(target: MediaTarget, to: MoveTo, photos: boolean, confirmed = false): Promise<void> {
    if (confirmed) say('Moving…')
    try {
      const done = await useMediaJobsStore.getState().watch(DOING.move, actOnMedia('move', target, { ...(to.newFolder ? { newFolder: to.newFolder } : { toFolderId: to.toFolderId ?? null }), confirmed }))
      say(doneLine('move', done, { photos, to: to.name }), { more: leftLine(done), changeId: done.changeId })
    } catch (err) {
      if (isApiError(err) && err.code === 'WHO_CAN_SEE') {
        setAsking({ change: err.data as MediaAudienceChange, photos, to: to.name, go: () => void move(target, to, photos, true) })
        return
      }
      say(messageOf(err), { bad: true })
    }
    await fresh()
  }, [say, fresh])

  const act = useCallback(async (action: MediaAction, selection: Selection, to?: MoveTo, madeIn?: MediaQuery): Promise<void> => {
    const { list, status, folders, setFolders, refreshStatus } = now.current
    // Pasted: the selection was made in another folder, which isn't on screen.
    if (madeIn) return carefully(targetOf(selection, madeIn), to!, false)
    const { query } = now.current
    const place = JSON.stringify(query)
    const same = () => JSON.stringify(now.current.query) === place
    // Set in stone here: what is selected or arrives later has no part in it.
    const target = targetOf(selection, query)
    const allowed = (thing: { mine: boolean; canEdit?: boolean }) => action === 'restore' || canChange(thing, status)
    const picked = list.now().items.filter((i) => isSelected(selection, itemKey(i.itemId)) && allowed(i))
    const ids = new Set(picked.map((i) => i.itemId))
    const deleted = list.now().deleted.filter((f) => isSelected(selection, folderKey(f.folderId)) && allowed(f))
    const inPlace = query.view || query.q ? [] : folders.filter((f) => f.parentId === query.folder)
    const folderIds = new Set((selection.all ? inPlace.filter((f) => isSelected(selection, folderKey(f.folderId))) : folders.filter((f) => selection.keys.has(folderKey(f.folderId)))).filter(allowed).map((f) => f.folderId))
    const photos = !selection.all && ![...selection.keys].some(isFolderKey) && picked.length > 0 && picked.every((i) => i.kind === 'photo')

    if (action === 'move') {
      const there = audienceOf(folders, to!.newFolder ? to!.newFolder.parentId : to!.toFolderId ?? null)
      const from = [...picked.map((i) => i.folderId), ...folders.filter((f) => folderIds.has(f.folderId)).map((f) => f.parentId), ...(selection.all ? [query.folder] : [])]
      if (from.some((id) => audienceOf(folders, id) !== there)) return carefully(target, to!, photos)
    }

    const leaves = action === 'trash' || action === 'restore' || action === 'erase' || (action === 'move' && isFolderOpen(query)) || (action === 'unpin' && query.view === 'pinned')
    // Everything is loaded or goes: nothing is left to wait for.
    const clears = Boolean(selection.all && leaves && selection.all.lockedFiles === 0 && selection.keys.size === 0)
    const settle = leaves ? list.leave([...ids]) : () => {}
    const toFolderId = to?.toFolderId ?? null
    list.edit((s): ItemsState => {
      if (clears) return { ...s, items: [], next: null, outline: [], deleted: [] }
      if (leaves) return { ...removeItems(s, ids, query), deleted: s.deleted.filter((f) => !deleted.includes(f)) }
      return picked.reduce((state, item) => replaceItem(state, action === 'move' ? { ...item, folderId: to?.newFolder ? item.folderId : toFolderId } : { ...item, pinned: action === 'pin' }, query), s)
    })
    if (folderIds.size && action === 'trash') setFolders((all) => all.filter((f) => !folderIds.has(f.folderId)))
    if (folderIds.size && action === 'move' && !to?.newFolder) setFolders((all) => all.map((f) => (folderIds.has(f.folderId) ? { ...f, parentId: toFolderId } : f)))

    try {
      const done = await useMediaJobsStore.getState().watch(
        DOING[action], actOnMedia(action, target, action === 'move' ? (to?.newFolder ? { newFolder: to.newFolder } : { toFolderId }) : {}),
      )
      settle()
      say(doneLine(action, done, { photos, to: to?.name }), { more: leftLine(done), changeId: action === 'erase' ? null : done.changeId })
      const surprises = done.left.files + done.left.folders + done.gone > 0
      // What is shown already is what happened, unless some of it wasn't, or it wasn't all here.
      if (!same() || surprises || selection.all || query.q) await now.current.list.refresh()
      if (!same() || surprises || folderIds.size || deleted.length || selection.all || to?.newFolder) await now.current.loadFolders()
      if (action === 'erase') refreshStatus()
    } catch (err) {
      settle()
      if (same()) now.current.list.edit((s) => (leaves ? insertItems(s, picked, query) : picked.reduce((state, item) => replaceItem(state, item, query), s)))
      say(messageOf(err), { bad: true })
      await fresh()
    }
  }, [say, fresh, carefully])

  /** Name, caption or date of one file. */
  const change = useCallback(async (item: MediaItem, patch: { name?: string; caption?: string; takenAt?: string | null }) => {
    const { list, query } = now.current
    const ending = item.name.slice(stemOf(item.name).length)
    list.edit((s) => replaceItem(s, {
      ...item, ...(patch.name && { name: `${patch.name}${ending}` }), ...(patch.caption !== undefined && { caption: patch.caption || null }),
      ...(patch.takenAt !== undefined && { takenAt: patch.takenAt, takenDay: patch.takenAt?.slice(0, 10) ?? item.addedDay }),
    }, query))
    try {
      const { changeId, ...saved } = await updateMediaItem(item.itemId, patch)
      now.current.list.edit((s) => replaceItem(s, { ...saved, sharedAt: item.sharedAt, sharedBy: item.sharedBy }, now.current.query))
      say(changeId ? `Renamed to ${saved.name}` : 'Saved', { changeId })
    } catch (err) {
      now.current.list.edit((s) => replaceItem(s, item, now.current.query))
      say(messageOf(err), { bad: true })
    }
  }, [say])

  const renameFolder = useCallback(async (folder: MediaFolder, name: string) => {
    const { setFolders, loadFolders } = now.current
    const to = (named: string) => setFolders((all) => all.map((f) => (f.folderId === folder.folderId ? { ...f, name: named } : f)))
    to(name)
    try {
      const { changeId } = await updateMediaFolder(folder.folderId, { name })
      say(`Renamed to ${name}`, { changeId })
      await loadFolders()
    } catch (err) {
      to(folder.name)
      say(messageOf(err), { bad: true })
    }
  }, [say])

  /** Off this person's own Shared with me. Their access stays, and nobody else's list changes. */
  const hide = useCallback(async (selection: Selection) => {
    try {
      const ids = await hideSharedMedia(targetOf(selection, now.current.query))
      await fresh()
      say('Removed from your list. You still have access, and nobody else’s list changed.', {
        onUndo: () => void unhideSharedMedia(ids).then(fresh).then(() => say('Undone'), (err) => say(messageOf(err), { bad: true })),
      })
    } catch (err) {
      say(messageOf(err), { bad: true })
    }
  }, [say, fresh])

  return { message, closeMessage: useCallback(() => setMessage(null), []), say, act, undo, change, renameFolder, hide, asking, stopAsking: useCallback(() => setAsking(null), []) }
}

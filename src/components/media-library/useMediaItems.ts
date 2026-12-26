// The files the page shows: the first page for a place and its filters, then
// the next ones as the person scrolls. A change shows here at once (`edit`)
// before the server has answered. A late answer to an earlier question is dropped.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { removeItems, type ListState } from '@/lib/media/listState'
import { isApiError } from '@/services/apiClient'
import { getMediaTrash, listMediaItems } from '@/services/mediaLibraryService'
import type { MediaItem, MediaQuery, MediaRun, MediaTrashFolder } from '@/services/types/mediaLibrary'

export interface ItemsState extends ListState {
  /** The folders a search found. */
  folderIds: string[]
  /** The trash's own folders. */
  deleted: MediaTrashFolder[]
  loading: boolean
  error: string | null
}
const START: ItemsState = { items: [], next: null, outline: [], edge: null, folderIds: [], deleted: [], loading: true, error: null }
const PAGE = 200
/** After a change the list is read again this deep at most; the rest comes back as it is scrolled to. */
const REFRESH_PAGES = 5

type Page = { items: MediaItem[]; next: string | null; outline?: MediaRun[]; folderIds?: string[]; folders?: MediaTrashFolder[] }
const readPage = (query: MediaQuery, cursor: string | null, limit?: number): Promise<Page> =>
  (query.view === 'trash' ? getMediaTrash(cursor) : listMediaItems(query, cursor, limit))

export function useMediaItems(query: MediaQuery) {
  const key = JSON.stringify(query)
  const [state, setState] = useState<ItemsState>(START)
  const latest = useRef(state)
  const asked = useRef(0)
  const edits = useRef(0)
  const more = useRef<Promise<{ items: MediaItem[]; next: string | null } | null> | null>(null)
  /** Taken off while the server is still at it: an answer from before must not bring them back. */
  const leaving = useRef(new Set<string>())

  const put = useCallback((next: ItemsState) => {
    latest.current = next
    setState(next)
  }, [])
  const hideLeaving = useCallback((s: ItemsState, q: MediaQuery) => (leaving.current.size ? removeItems(s, leaving.current, q) : s), [])

  const load = useCallback(async function read(quiet = false): Promise<void> {
    const q = JSON.parse(key) as MediaQuery
    const turn = (asked.current += 1)
    const edit = edits.current
    more.current = null
    if (!quiet) put(START)
    const want = quiet ? latest.current.items.length : 0
    try {
      const first = await readPage(q, null, want > 0 ? PAGE : undefined)
      const items = [...first.items]
      let { next } = first
      for (let pages = 1; next && items.length < want && pages < REFRESH_PAGES && turn === asked.current; pages += 1) {
        const page = await readPage(q, next, PAGE)
        items.push(...page.items)
        next = page.next
      }
      if (turn !== asked.current) return
      // Something changed while this was on its way: what it says may be from before. Ask again.
      if (edit !== edits.current && quiet) return void (await read(true))
      put(hideLeaving({
        items, next, outline: first.outline ?? [], edge: items[items.length - 1] ?? null,
        folderIds: first.folderIds ?? [], deleted: first.folders ?? [], loading: false, error: null,
      }, q))
    } catch (err) {
      if (turn !== asked.current) return
      // Not theirs to see any more: nothing of it stays on screen.
      const gone = isApiError(err) && (err.status === 403 || err.status === 404)
      put({ ...(quiet && !gone ? latest.current : START), loading: false, error: err instanceof Error && err.message ? err.message : 'The files couldn’t be loaded.' })
    }
  }, [key, put, hideLeaving])
  const refresh = useCallback(() => load(true), [load])

  useEffect(() => { void load() }, [load])

  /** The next page, once however many ask: resolves to what it added. */
  const loadMore = useCallback((limit?: number) => {
    const { next } = latest.current
    if (!next) return Promise.resolve(null)
    if (more.current) return more.current
    const q = JSON.parse(key) as MediaQuery
    const turn = asked.current
    const work = readPage(q, next, limit).then(
      (page) => {
        if (turn !== asked.current) return null
        const have = new Set(latest.current.items.map((i) => i.itemId))
        const fresh = page.items.filter((i) => !have.has(i.itemId))
        put(hideLeaving({ ...latest.current, items: [...latest.current.items, ...fresh], next: page.next, edge: page.items[page.items.length - 1] ?? latest.current.edge, error: null }, q))
        return { items: fresh, next: page.next }
      },
      () => {
        if (turn === asked.current) put({ ...latest.current, error: 'The rest couldn’t be loaded.' })
        return null
      },
    ).finally(() => { if (more.current === work) more.current = null })
    more.current = work
    return work
  }, [key, put, hideLeaving])

  /** Loads on until `enough` says so, or everything is here. False when it couldn't. */
  const loadUntil = useCallback(async (enough: (items: MediaItem[]) => boolean) => {
    while (latest.current.next && !enough(latest.current.items)) if (!(await loadMore(PAGE))) return false
    return enough(latest.current.items)
  }, [loadMore])

  /** Shows a change at once. */
  const edit = useCallback((change: (s: ItemsState) => ItemsState) => {
    edits.current += 1
    put(change(latest.current))
  }, [put])
  /** Takes files off until the server has answered; call what it returns then. */
  const leave = useCallback((ids: string[]) => {
    ids.forEach((id) => leaving.current.add(id))
    return () => ids.forEach((id) => leaving.current.delete(id))
  }, [])
  const now = useCallback(() => latest.current, [])

  return { ...state, reload: load, refresh, loadMore, loadUntil, edit, leave, now }
}
export type MediaItems = ReturnType<typeof useMediaItems>

// The files the page shows: the first page for a set of filters, then the next
// ones as the person scrolls. A late answer to an earlier question is dropped.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { listMediaItems } from '@/services/mediaLibraryService'
import type { MediaItem, MediaQuery } from '@/services/types/mediaLibrary'

interface State { items: MediaItem[]; next: string | null; folderIds: string[]; loading: boolean; error: string | null }
const START: State = { items: [], next: null, folderIds: [], loading: true, error: null }

export function useMediaItems(query: MediaQuery, on: boolean) {
  const [state, setState] = useState<State>(START)
  const key = JSON.stringify(query)
  const asked = useRef(0)
  const more = useRef<Promise<{ items: MediaItem[]; next: string | null } | null> | null>(null)
  const latest = useRef(state)
  useEffect(() => { latest.current = state })

  const load = useCallback(async (quiet = false) => {
    const turn = (asked.current += 1)
    more.current = null
    if (!quiet) setState(START)
    try {
      const page = await listMediaItems(JSON.parse(key) as MediaQuery)
      if (turn === asked.current) setState({ ...page, loading: false, error: null })
    } catch (err) {
      if (turn === asked.current) setState((s) => ({ ...(quiet ? s : START), loading: false, error: err instanceof Error && err.message ? err.message : 'The files couldn’t be loaded.' }))
    }
  }, [key])

  useEffect(() => { if (on) void load() }, [on, load])

  /** The next page, once however many ask: resolves to what it added. */
  const loadMore = useCallback(() => {
    const { next } = latest.current
    if (!next) return Promise.resolve(null)
    if (more.current) return more.current
    const turn = asked.current
    const work = listMediaItems(JSON.parse(key) as MediaQuery, next).then(
      (page) => {
        if (turn !== asked.current) return null
        const have = new Set(latest.current.items.map((i) => i.itemId))
        const fresh = page.items.filter((i) => !have.has(i.itemId))
        const state = { ...latest.current, items: [...latest.current.items, ...fresh], next: page.next, error: null }
        latest.current = state
        setState(state)
        return { items: fresh, next: page.next }
      },
      () => {
        if (turn === asked.current) setState((s) => ({ ...s, error: 'The rest couldn’t be loaded.' }))
        return null
      },
    ).finally(() => { if (more.current === work) more.current = null })
    more.current = work
    return work
  }, [key])

  const replace = useCallback((item: MediaItem) => setState((s) => ({ ...s, items: s.items.map((i) => (i.itemId === item.itemId ? item : i)) })), [])

  return { ...state, reload: load, loadMore, replace }
}

// The photos and videos of a folder in one state, a page at a time, for the
// Share with families window. An answer for a list that was left is dropped.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { listAlbumItems } from '@/services/mediaAlbumsService'
import type { AlbumItem, AlbumState } from '@/services/types/mediaLibrary'

const messageOf = (err: unknown) => (err instanceof Error && err.message ? err.message : 'They couldn’t be loaded. Try again.')

export function useAlbumItems(folderId: string, state: AlbumState | undefined, withSubfolders: boolean | undefined) {
  const key = `${folderId}|${state}|${withSubfolders}`
  const [list, setList] = useState<{ key: string; items: AlbumItem[]; next: string | null; loading: boolean; error: string | null }>({ key: '', items: [], next: null, loading: true, error: null })
  const now = useRef(key)
  const load = useCallback(async (cursor: string | null) => {
    now.current = key
    setList((l) => (cursor && l.key === key ? { ...l, loading: true, error: null } : { key, items: [], next: null, loading: true, error: null }))
    try {
      const page = await listAlbumItems(folderId, { state, withSubfolders, cursor })
      if (now.current !== key) return
      setList((l) => {
        const have = new Set(l.items.map((i) => i.itemId))
        return { key, items: [...l.items, ...page.items.filter((i) => !have.has(i.itemId))], next: page.next, loading: false, error: null }
      })
    } catch (err) {
      if (now.current === key) setList((l) => ({ ...l, loading: false, error: messageOf(err) }))
    }
  }, [key, folderId, state, withSubfolders])
  useEffect(() => { void load(null) }, [load])
  // Everything loaded was approved or hidden, and there is more.
  const emptied = list.key === key && !list.loading && !list.error && list.items.length === 0 ? list.next : null
  useEffect(() => { if (emptied) void load(emptied) }, [emptied, load])
  const drop = useCallback((ids: string[]) => setList((l) => ({ ...l, items: l.items.filter((i) => !ids.includes(i.itemId)) })), [])
  return { items: list.items, next: list.next, loading: list.loading || list.key !== key, error: list.error, more: () => void load(list.next), reload: () => void load(null), drop }
}

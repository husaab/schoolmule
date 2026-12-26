// src/lib/media/selection.ts
// What is selected in the Media Library, the same rules on the web and in the
// app. Files and folders are told apart by their key ("i:…", "f:…").
//
// Either some keys, or everything the place held at a moment (`all`), loaded
// or not, less the keys taken out again. Pure.

import type { MediaQuery, MediaSummary, MediaTarget } from '@/services/types/mediaLibrary'

export type MediaKey = string
export const itemKey = (id: string): MediaKey => `i:${id}`
export const folderKey = (id: string): MediaKey => `f:${id}`
export const isFolderKey = (key: MediaKey): boolean => key.startsWith('f:')
export const idOf = (key: MediaKey): string => key.slice(2)

export interface Selection {
  all: MediaSummary | null
  /** The keys selected, or with `all`, the ones left out. */
  keys: ReadonlySet<MediaKey>
  /** Where Shift+click and Shift+arrow count from. */
  anchor: MediaKey | null
}

export const NOTHING: Selection = { all: null, keys: new Set(), anchor: null }

export const isSelected = (s: Selection, key: MediaKey): boolean => s.keys.has(key) !== (s.all !== null)
export const selectedCount = (s: Selection): number => (s.all ? s.all.files + s.all.folders - s.keys.size : s.keys.size)
export const isEmpty = (s: Selection): boolean => selectedCount(s) <= 0

const tidy = (s: Selection): Selection => (isEmpty(s) ? NOTHING : s)

export const selectOnly = (key: MediaKey): Selection => ({ all: null, keys: new Set([key]), anchor: key })

export function toggle(s: Selection, key: MediaKey): Selection {
  const keys = new Set(s.keys)
  if (!keys.delete(key)) keys.add(key)
  return tidy({ ...s, keys, anchor: key })
}

/** Turns many on or off at once: a day's heading. */
export function setMany(s: Selection, many: MediaKey[], on: boolean): Selection {
  const keys = new Set(s.keys)
  const listed = on !== (s.all !== null)
  for (const key of many) if (listed) keys.add(key); else keys.delete(key)
  return tidy({ ...s, keys, anchor: many[0] ?? s.anchor })
}

/** Everything from the anchor to `key`, in the order on screen. `add` keeps what was selected before. */
export function selectRange(s: Selection, order: MediaKey[], key: MediaKey, add = false): Selection {
  const from = s.anchor === null ? -1 : order.indexOf(s.anchor)
  const to = order.indexOf(key)
  if (to < 0) return s
  if (from < 0) return add ? setMany(s, [key], true) : selectOnly(key)
  const run = order.slice(Math.min(from, to), Math.max(from, to) + 1)
  if (add) return { ...setMany(s, run, true), anchor: s.anchor }
  return { all: null, keys: new Set(run), anchor: s.anchor }
}

/** While a box is drawn or a finger dragged: what it touches now, on top of `base` (what to keep), never of its own earlier shapes. */
export const selectTouched = (base: Selection, touched: MediaKey[]): Selection =>
  (touched.length === 0 ? base : { ...setMany(base, touched, true), anchor: base.anchor ?? touched[0] })

/** Everything here. With all of it loaded that is a list of keys; else the server's count stands for the rest. */
export const selectAll = (order: MediaKey[], summary: MediaSummary | null): Selection =>
  tidy(summary ? { all: summary, keys: new Set(), anchor: null } : { all: null, keys: new Set(order), anchor: order[0] ?? null })

/** Lets go of what isn't there any more. */
export function without(s: Selection, gone: ReadonlySet<MediaKey>): Selection {
  if (s.all || ![...s.keys].some((k) => gone.has(k))) return s
  return tidy({ all: null, keys: new Set([...s.keys].filter((k) => !gone.has(k))), anchor: s.anchor && gone.has(s.anchor) ? null : s.anchor })
}

/** For the server. `query` is the place the selection was made in. */
export function targetOf(s: Selection, query: MediaQuery): MediaTarget {
  const keys = [...s.keys]
  const itemIds = keys.filter((k) => !isFolderKey(k)).map(idOf)
  const folderIds = keys.filter(isFolderKey).map(idOf)
  if (s.all) {
    const { view, folder, q, type, by } = query
    return { all: { view, folder, q, type, by }, asOf: s.all.asOf, exceptItemIds: itemIds, exceptFolderIds: folderIds }
  }
  // Seen in an open folder: a file no longer in it was moved by someone else, and is left there.
  return { itemIds, folderIds, ...(!query.view && !query.q && { from: query.folder }) }
}

/** One action takes at most this many by id; more than that is "Select all". */
export const IDS_MAX = 10_000

// src/lib/media/listState.ts
// The files on screen, as a value: the loaded ones in the server's order, how
// many more there are under each heading, and what a change does to them. The
// screen shows a change with these at once and asks the server after. The same
// on the web and in the app. Pure.

import type { MediaItem, MediaQuery, MediaRun } from '@/services/types/mediaLibrary'
import { dayLabel, isFolderOpen } from './library'

export interface ListState {
  items: MediaItem[]
  /** Hand back for the next page; null when everything is loaded. */
  next: string | null
  outline: MediaRun[]
  /** The last file the server sent: the next page starts after it, even when it has gone from the list since. */
  edge: MediaItem | null
}

/** The heading a file stands under. */
const runOf = (item: MediaItem, query: MediaQuery): Pick<MediaRun, 'pinned' | 'day'> => ({
  pinned: item.pinned && isFolderOpen(query),
  day: query.view === 'trash' ? null : query.sort === 'taken' ? item.takenDay : query.sort === 'added' ? item.addedDay : null,
})
const runKey = (run: Pick<MediaRun, 'pinned' | 'day'>): string => (run.pinned ? 'pinned' : run.day ?? 'all')

const sortValue = (item: MediaItem, query: MediaQuery): string | number => {
  if (query.view === 'trash') return new Date(item.deletedAt ?? 0).getTime()
  switch (query.sort) {
    case 'shared': return new Date(item.sharedAt ?? 0).getTime()
    // Without a date of its own a file sorts by when it was added; the clock isn't sent, so it goes last in its day.
    case 'taken': return item.takenAt ?? `${item.takenDay}T23:59:59`
    case 'added': return new Date(item.addedAt).getTime()
    case 'size': return item.sizeBytes
    case 'person': return item.addedBy.name.toLowerCase()
    default: return item.name.toLowerCase()
  }
}

/** The server's order: pinned first in an open folder, then the sort, then the id. */
export function compareItems(a: MediaItem, b: MediaItem, query: MediaQuery): number {
  if (isFolderOpen(query) && a.pinned !== b.pinned) return a.pinned ? -1 : 1
  const down = query.view === 'trash' || query.dir === 'desc' ? -1 : 1
  const [x, y] = [sortValue(a, query), sortValue(b, query)]
  if (x !== y) return (x < y ? -1 : 1) * down
  return a.itemId === b.itemId ? 0 : (a.itemId < b.itemId ? -1 : 1) * down
}

function count(outline: MediaRun[], run: Pick<MediaRun, 'pinned' | 'day'>, by: number, query: MediaQuery): MediaRun[] {
  const key = runKey(run)
  // Pinned files span days: any of their runs will do.
  const at = outline.findIndex((r) => runKey(r) === key && r.count + by >= 0)
  if (at >= 0) return outline.map((r, i) => (i === at ? { ...r, count: r.count + by } : r)).filter((r) => r.count > 0)
  if (by <= 0) return outline
  const down = query.dir === 'desc'
  const after = outline.findIndex((r) => (run.pinned ? true : !r.pinned && (r.day ?? '') !== (run.day ?? '') && ((r.day ?? '') < (run.day ?? '')) === down))
  const made = { ...run, count: by }
  return after < 0 ? [...outline, made] : [...outline.slice(0, after), made, ...outline.slice(after)]
}

export function removeItems<S extends ListState>(state: S, ids: ReadonlySet<string>, query: MediaQuery): S {
  const gone = state.items.filter((i) => ids.has(i.itemId))
  if (gone.length === 0) return state
  return {
    ...state,
    items: state.items.filter((i) => !ids.has(i.itemId)),
    outline: gone.reduce((outline, item) => count(outline, runOf(item, query), -1, query), state.outline),
  }
}

/** Puts files where the sort wants them. One that belongs after the last page loaded is only counted: it comes with its own page. */
export function insertItems<S extends ListState>(state: S, added: MediaItem[], query: MediaQuery): S {
  const have = new Set(state.items.map((i) => i.itemId))
  const fresh = added.filter((i) => !have.has(i.itemId)).sort((a, b) => compareItems(a, b, query))
  if (fresh.length === 0) return state
  const items: MediaItem[] = []
  let outline = state.outline
  let at = 0
  for (const old of state.items) {
    while (at < fresh.length && compareItems(fresh[at], old, query) < 0) items.push(fresh[at++])
    items.push(old)
  }
  items.push(...fresh.slice(at).filter((i) => state.next === null || (state.edge !== null && compareItems(i, state.edge, query) <= 0)))
  for (const item of fresh) outline = count(outline, runOf(item, query), 1, query)
  return { ...state, items, outline }
}

/** A changed file, moved to its new place when its name, date or pin moved it. */
export function replaceItem<S extends ListState>(state: S, item: MediaItem, query: MediaQuery): S {
  const old = state.items.find((i) => i.itemId === item.itemId)
  if (!old) return state
  const same = compareItems(old, item, query) === 0 && runKey(runOf(old, query)) === runKey(runOf(item, query))
  if (same) return { ...state, items: state.items.map((i) => (i === old ? item : i)) }
  return insertItems(removeItems(state, new Set([item.itemId]), query), [item], query)
}

/** Whether a file shows in this place. A search is left to the server. */
export function belongs(item: MediaItem, query: MediaQuery): boolean {
  if (query.type && item.kind !== query.type) return false
  if (query.by && item.addedBy.userId !== query.by) return false
  if (query.view === 'trash') return item.deletedAt !== null
  if (query.view === 'pinned') return item.pinned
  if (query.view === 'shared') return item.sharedAt !== null
  if (query.view === 'recent') return true
  return !query.q && item.folderId === query.folder
}

/** The files under one heading: `count` of them from index `start`, of which the first ones may be loaded. */
export interface Section { key: string; label: string | null; start: number; count: number }

/** Headings over the whole place, loaded or not, so the page has its full height from the start. */
export function sectionsOf(state: ListState, query: MediaQuery): Section[] {
  const out: Section[] = []
  const loaded = new Map<string, number>()
  const add = (run: Pick<MediaRun, 'pinned' | 'day'>, n: number) => {
    const key = runKey(run)
    const last = out[out.length - 1]
    if (last?.key === key) last.count += n
    else out.push({ key, label: run.pinned ? 'Pinned' : run.day && dayLabel(run.day), start: (last?.start ?? 0) + (last?.count ?? 0), count: n })
  }
  for (const item of state.items) {
    const run = runOf(item, query)
    add(run, 1)
    loaded.set(runKey(run), (loaded.get(runKey(run)) ?? 0) + 1)
  }
  if (state.next === null) return out
  const lastKey = out[out.length - 1]?.key
  let reached = lastKey === undefined
  for (const run of state.outline) {
    const key = runKey(run)
    if (key === lastKey) reached = true
    if (!reached) continue
    // Several pinned runs share one heading: what is loaded comes off the first of them.
    const have = Math.min(run.count, loaded.get(key) ?? 0)
    loaded.set(key, (loaded.get(key) ?? 0) - have)
    if (run.count > have) add(run, run.count - have)
  }
  return out
}

export const totalOf = (sections: Section[]): number => sections.reduce((sum, s) => sum + s.count, 0)
